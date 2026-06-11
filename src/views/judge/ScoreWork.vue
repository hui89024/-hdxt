<template>
  <div class="judge-layout">
    <div class="judge-header">
      <div class="header-left">
        <el-button text style="color:#fff" @click="$router.push('/judge')"><el-icon><ArrowLeft /></el-icon> 返回列表</el-button>
        <h2>作品打分</h2>
      </div>
    </div>
    
    <div class="score-content" v-loading="loading">
      <el-row :gutter="24" v-if="work">
        <el-col :span="12">
          <div class="image-panel">
            <el-image :src="work.imageUrl" fit="contain" class="work-image" :preview-src-list="[work.imageUrl]" :z-index="9999" />
          </div>
        </el-col>
        
        <el-col :span="12">
          <div class="score-panel">
            <h3>评分</h3>
            <div class="ai-bar" v-if="aiAvailable">
              <el-button :loading="aiLoading" @click="fetchAiScore">
                <el-icon><MagicStick /></el-icon>
                AI辅助评分
              </el-button>
              <el-button v-if="aiDraft" @click="applyAiSuggestion(aiDraft)">
                应用AI暂存
              </el-button>
              <span v-if="aiHint" class="ai-hint">{{ aiHint }}</span>
            </div>
            <el-form :model="scoreForm" label-width="100px" size="large">
              <el-form-item v-for="dim in dimensions" :key="dim.id" :label="dim.name">
                <el-slider v-model="scoreForm.dimensionScores[dim.id]" :max="dim.max_score" show-input />
                <span class="max-label">满分 {{ dim.max_score }}</span>
              </el-form-item>
              
              <el-form-item label="总分">
                <div class="total-score">{{ totalScore }}</div>
              </el-form-item>
              
              <el-form-item label="评语">
                <el-input v-model="scoreForm.comment" type="textarea" :rows="3" placeholder="可选" />
              </el-form-item>
              
              <el-form-item>
                <el-button type="primary" @click="submitScore" :loading="submitting" style="width:100%">
                  提交评分
                </el-button>
              </el-form-item>
            </el-form>
          </div>
        </el-col>
      </el-row>
      
      <el-empty v-else description="作品不存在" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { judgeApi } from '../../api'
import { ElMessage } from 'element-plus'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const submitting = ref(false)
const work = ref(null)
const works = ref([])
const dimensions = ref([])
const aiAvailable = ref(false)
const aiLoading = ref(false)
const aiHint = ref('')
const aiDraft = ref(null)

const scoreForm = reactive({
  dimensionScores: {},
  comment: ''
})

const totalScore = computed(() => {
  return Object.values(scoreForm.dimensionScores).reduce((sum, v) => sum + (v || 0), 0)
})

function resetScoreForm() {
  Object.keys(scoreForm.dimensionScores).forEach(key => {
    delete scoreForm.dimensionScores[key]
  })
  scoreForm.comment = ''
}

function applyDimensionScores(source = {}) {
  dimensions.value.forEach(dim => {
    scoreForm.dimensionScores[dim.id] = source[dim.id] ?? 0
  })
}

function getNextWorkId(currentWorkId) {
  if (!works.value.length) return null

  const currentIndex = works.value.findIndex(item => item.id === currentWorkId)
  const orderedWorks = currentIndex >= 0
    ? [...works.value.slice(currentIndex + 1), ...works.value.slice(0, currentIndex)]
    : [...works.value]

  const nextUnscored = orderedWorks.find(item => !item.scored)
  return nextUnscored?.id || null
}

async function loadData() {
  loading.value = true
  try {
    resetScoreForm()
    work.value = null
    aiDraft.value = null
    let currentDimensionScores = {}

    const [worksRes, configRes] = await Promise.all([
      judgeApi.getWorks(),
      judgeApi.scoringConfig()
    ])
    
    if (worksRes.code === 200) {
      works.value = worksRes.data.works || []
      aiAvailable.value = !!worksRes.data.aiAvailable
      const w = works.value.find(w => w.id === parseInt(route.params.id))
      if (w) {
        work.value = w
        // 恢复已打分的数据
        if (w.scored && w.myDimensionScores) {
          currentDimensionScores = typeof w.myDimensionScores === 'string'
            ? JSON.parse(w.myDimensionScores) 
            : w.myDimensionScores
        }
        if (w.myComment) scoreForm.comment = w.myComment
        if (w.aiDrafted) {
          aiDraft.value = {
            total: w.aiDraftScore,
            dimensions: typeof w.aiDraftDimensionScores === 'string'
              ? JSON.parse(w.aiDraftDimensionScores)
              : w.aiDraftDimensionScores,
            comment: w.aiDraftComment
          }
          aiHint.value = '已有AI暂存建议'
        } else {
          aiHint.value = ''
        }
      }
    }
    if (configRes.code === 200) {
      dimensions.value = configRes.data.dimensions || []
      applyDimensionScores(currentDimensionScores)
    }
  } finally { loading.value = false }
}

async function submitScore() {
  submitting.value = true
  try {
    const res = await judgeApi.submitScore({
      workId: parseInt(route.params.id),
      score: totalScore.value,
      dimensionScores: { ...scoreForm.dimensionScores },
      comment: scoreForm.comment
    })
    if (res.code === 200) {
      ElMessage.success('评分已提交')
      const nextWorkId = getNextWorkId(parseInt(route.params.id))
      if (nextWorkId) {
        router.replace(`/judge/score/${nextWorkId}`)
      } else {
        ElMessage.info('当前阶段作品已全部评分')
        router.replace('/judge')
      }
    } else ElMessage.error(res.msg)
  } finally { submitting.value = false }
}

function applyAiSuggestion(data) {
  if (data?.dimensions && typeof data.dimensions === 'object') {
    Object.entries(data.dimensions).forEach(([key, value]) => {
      if (scoreForm.dimensionScores[key] !== undefined) {
        scoreForm.dimensionScores[key] = Number(value) || 0
      }
    })
  }
  if (data?.comment) scoreForm.comment = data.comment
  aiHint.value = 'AI建议已填充，可继续人工调整'
}

async function fetchAiScore() {
  aiLoading.value = true
  aiHint.value = ''
  try {
    const res = await judgeApi.aiScore({ workId: parseInt(route.params.id) })
    if (res.code === 200) {
      applyAiSuggestion(res.data)
      ElMessage.success('AI建议已生成')
    } else {
      ElMessage.error(res.msg)
    }
  } finally {
    aiLoading.value = false
  }
}

onMounted(loadData)
watch(() => route.params.id, () => {
  loadData()
})
</script>

<style scoped>
.judge-layout { min-height: 100vh; background: #F8F9FB; }
.judge-header {
  background: linear-gradient(135deg, #9B2335 0%, #D4514E 100%);
  color: #fff; padding: 16px 24px; display: flex; align-items: center; gap: 16px;
  box-shadow: 0 2px 12px rgba(155,35,53,0.2);
}
.header-left { display: flex; align-items: center; gap: 16px; }
.header-left h2 { font-size: 1.2em; }
.score-content { max-width: 1000px; margin: 24px auto; padding: 0 24px; }
.image-panel { background: #fff; border-radius: 12px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); display: flex; align-items: center; justify-content: center; overflow: hidden; }
.work-image { width: 100%; height: auto; max-height: none; border-radius: 8px; }
.image-panel :deep(.el-image) { width: 100%; height: auto; max-height: none; }
.image-panel :deep(.el-image__inner) { width: 100%; height: auto; max-height: none; object-fit: contain; }
.image-panel :deep(.el-image__wrapper) { width: 100%; height: auto; max-height: none; }
.score-panel { background: #fff; border-radius: 12px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); }
.score-panel h3 { margin-bottom: 20px; color: #1e293b; }
.ai-bar { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
.ai-hint { color: #64748b; font-size: 13px; }
.max-label { color: #94a3b8; font-size: 12px; }
.total-score { font-size: 2.4em; font-weight: bold; color: #9B2335; }
@media (max-width: 768px) {
  .judge-header { padding: 12px 16px; }
  .header-left h2 { font-size: 1em; }
  .score-content { padding: 0 16px; margin: 16px auto; max-width: 100%; }
  .score-content :deep(.el-col-12) { max-width: 100% !important; flex: 0 0 100% !important; }
  .image-panel { padding: 12px; overflow: hidden; }
  .work-image { width: 100%; height: auto; max-height: none !important; object-fit: contain !important; }
  .image-panel :deep(.el-image) { width: 100% !important; height: auto !important; max-height: none !important; }
  .image-panel :deep(.el-image__inner) { width: 100% !important; height: auto !important; max-height: none !important; object-fit: contain !important; }
  .image-panel :deep(.el-image__wrapper) { width: 100% !important; height: auto !important; max-height: none !important; }
  .score-panel { padding: 16px; }
  .score-panel :deep(.el-form-item__label) { width: 70px !important; }
}
</style>
