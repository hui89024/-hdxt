<template>
  <div class="judge-layout">
    <div class="judge-header">
      <div class="header-left">
        <h2>评委打分系统</h2>
        <el-tag v-if="stage > 0">{{ stageLabel }}</el-tag>
        <el-tag v-if="myJudgeType" :type="judgeTypeTagType">{{ myJudgeTypeLabel }}</el-tag>
      </div>
      <div class="header-right">
        <el-button @click="$router.push('/judge/records')"><el-icon><List /></el-icon> 打分记录</el-button>
        <el-button text @click="logout"><el-icon><SwitchButton /></el-icon> 退出</el-button>
      </div>
    </div>
    
    <div class="judge-content" v-loading="loading">
      <el-alert v-if="noPermission" title="您不是当前阶段的评委" type="warning" :closable="false" show-icon>
        <template #default>
          <p>您是{{ myJudgeTypeLabel }}，当前阶段为{{ stageLabel }}，无需参与评分。</p>
        </template>
      </el-alert>
      
      <el-alert v-else-if="stage === 0" title="当前不在评分阶段" type="info" :closable="false" show-icon />
      
      <template v-else>
        <div class="filter-bar">
          <el-radio-group v-model="filterScored" @change="filterWorks">
            <el-radio-button :value="0">全部</el-radio-button>
            <el-radio-button :value="1">未打分</el-radio-button>
            <el-radio-button :value="2">已打分</el-radio-button>
            <el-radio-button :value="3">已暂存</el-radio-button>
          </el-radio-group>
          <template v-if="aiAvailable">
            <el-checkbox
              v-model="allVisibleUnscoredSelected"
              :disabled="visibleUnscoredWorks.length === 0"
              @change="toggleVisibleSelection"
            >
              全选未打分
            </el-checkbox>
            <el-button :loading="batchLoading" @click="runBatchAi('draft')">
              <el-icon><MagicStick /></el-icon>
              批量AI暂存
            </el-button>
            <el-button type="primary" :loading="batchLoading" @click="confirmBatchSubmit">
              <el-icon><Finished /></el-icon>
              批量AI提交
            </el-button>
            <span class="selected-info">已选 {{ selectedWorkIds.length }} 件</span>
          </template>
          <span class="scored-info">已完成 {{ scoredCount }}/{{ filteredWorks.length }}</span>
        </div>
        
        <div class="work-grid">
          <div
            class="work-card"
            v-for="work in filteredWorks"
            :key="work.id"
            :class="{ scored: work.scored, selected: selectedWorkIds.includes(work.id) }"
          >
            <el-checkbox
              v-if="aiAvailable && !work.scored"
              class="work-check"
              :model-value="selectedWorkIds.includes(work.id)"
              @change="checked => toggleWorkSelection(work.id, checked)"
            />
            <el-image :src="work.imageUrl" fit="cover" class="card-img" />
            <div class="card-body">
              <div class="tag-group">
                <el-tag v-if="work.scored" type="success" size="small">已打分</el-tag>
                <el-tag v-else type="warning" size="small">未打分</el-tag>
                <el-tag v-if="work.aiDrafted && !work.scored" type="info" size="small">AI暂存</el-tag>
              </div>
              <el-button type="primary" size="small" @click="$router.push(`/judge/score/${work.id}`)">
                {{ work.scored ? '修改评分' : '开始打分' }}
              </el-button>
            </div>
          </div>
        </div>
        
        <el-empty v-if="filteredWorks.length === 0" description="暂无待打分作品" />
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { judgeApi } from '../../api'
import { useUserStore } from '../../stores/user'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'

const userStore = useUserStore()
const router = useRouter()
const loading = ref(false)
const works = ref([])
const stage = ref(0)
const noPermission = ref(false)
const filterScored = ref(0)
const aiAvailable = ref(false)
const batchLoading = ref(false)
const selectedWorkIds = ref([])

const myJudgeType = computed(() => {
  const user = JSON.parse(localStorage.getItem('user') || 'null')
  return user?.judge_type || 0
})

const judgeTypeLabels = { 0: '未分配', 1: '初评评委', 2: '复评评委', 3: '终评评委' }
const myJudgeTypeLabel = computed(() => judgeTypeLabels[myJudgeType.value] || '未分配')
const judgeTypeTagType = computed(() => {
  const map = { 0: 'info', 1: 'success', 2: 'warning', 3: 'danger' }
  return map[myJudgeType.value] || 'info'
})

const stageLabels = { 0: '未开始', 1: '初评阶段', 2: '复评阶段', 3: '终评阶段' }
const stageLabel = computed(() => stageLabels[stage.value] || '未知')

const filteredWorks = computed(() => {
  let list = works.value
  if (filterScored.value === 1) list = list.filter(w => !w.scored)
  else if (filterScored.value === 2) list = list.filter(w => w.scored)
  else if (filterScored.value === 3) list = list.filter(w => !w.scored && w.aiDrafted)
  return list
})

const scoredCount = computed(() => filteredWorks.value.filter(w => w.scored).length)
const selectedUnscoredWorkIds = computed(() => {
  const unscoredIds = new Set(works.value.filter(w => !w.scored).map(w => w.id))
  return selectedWorkIds.value.filter(id => unscoredIds.has(id))
})
const visibleUnscoredWorks = computed(() => filteredWorks.value.filter(w => !w.scored))
const allVisibleUnscoredSelected = computed({
  get() {
    return visibleUnscoredWorks.value.length > 0
      && visibleUnscoredWorks.value.every(work => selectedWorkIds.value.includes(work.id))
  },
  set(value) {
    toggleVisibleSelection(value)
  }
})

function filterWorks() {} // reactive computed handles filtering

function logout() { userStore.logout(); router.push('/') }

function toggleWorkSelection(workId, checked) {
  if (checked) {
    if (!selectedWorkIds.value.includes(workId)) selectedWorkIds.value.push(workId)
  } else {
    selectedWorkIds.value = selectedWorkIds.value.filter(id => id !== workId)
  }
}

function toggleVisibleSelection(checked) {
  const visibleIds = visibleUnscoredWorks.value.map(work => work.id)
  if (checked) {
    selectedWorkIds.value = [...new Set([...selectedWorkIds.value, ...visibleIds])]
  } else {
    selectedWorkIds.value = selectedWorkIds.value.filter(id => !visibleIds.includes(id))
  }
}

async function loadWorks() {
  const res = await judgeApi.getWorks()
  if (res.code === 200) {
    works.value = res.data.works || []
    stage.value = res.data.stage
    noPermission.value = !!res.data.noPermission
    aiAvailable.value = !!res.data.aiAvailable
    const availableIds = new Set(works.value.filter(work => !work.scored).map(work => work.id))
    selectedWorkIds.value = selectedWorkIds.value.filter(id => availableIds.has(id))
  }
}

async function runBatchAi(mode) {
  if (selectedUnscoredWorkIds.value.length === 0) {
    return ElMessage.info('请先选择需要批量打分的未打分作品')
  }

  batchLoading.value = true
  try {
    const res = await judgeApi.batchAiScore({
      mode,
      workIds: selectedUnscoredWorkIds.value
    })
    if (res.code === 200) {
      ElMessage.success(res.msg)
      await loadWorks()
    } else {
      ElMessage.error(res.msg)
    }
  } finally {
    batchLoading.value = false
  }
}

async function confirmBatchSubmit() {
  await ElMessageBox.confirm(
    `批量AI提交会将已选 ${selectedUnscoredWorkIds.value.length} 件作品直接写入正式评分记录，提交后仍可逐件修改评分。确定继续？`,
    '批量AI提交',
    { type: 'warning' }
  )
  await runBatchAi('submit')
}

onMounted(async () => {
  loading.value = true
  try {
    await loadWorks()
  } finally { loading.value = false }
})
</script>

<style scoped>
.judge-layout { min-height: 100vh; background: #F8F9FB; }
.judge-header {
  background: linear-gradient(135deg, #9B2335 0%, #D4514E 100%);
  color: #fff; padding: 16px 24px; display: flex; justify-content: space-between; align-items: center;
  box-shadow: 0 2px 12px rgba(155,35,53,0.2);
}
.header-left { display: flex; align-items: center; gap: 12px; }
.header-left h2 { font-size: 1.2em; }
.header-right { display: flex; gap: 8px; }
.header-right .el-button { color: #fff; }
.judge-content { max-width: 1200px; margin: 24px auto; padding: 0 24px; }
.filter-bar { display: flex; align-items: center; gap: 8px; margin-bottom: 20px; background: #fff; padding: 16px; border-radius: 8px; }
.selected-info { color: #64748b; font-size: 14px; }
.scored-info { margin-left: auto; color: #94a3b8; font-size: 14px; }
.work-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
.work-card {
  background: #fff; border-radius: 8px; overflow: hidden; position: relative;
  box-shadow: 0 2px 8px rgba(0,0,0,0.05); transition: transform 0.2s;
}
.work-card:hover { transform: translateY(-4px); }
.work-card.scored { border-left: 3px solid #22c55e; }
.work-card.selected { outline: 2px solid #4A6FA5; }
.work-check { position: absolute; top: 10px; left: 10px; z-index: 2; background: rgba(255,255,255,0.9); border-radius: 4px; padding: 2px 6px; }
.card-img { width: 100%; height: 160px; }
.card-body { padding: 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.tag-group { display: flex; gap: 6px; flex-wrap: wrap; }
.code { font-family: monospace; color: #9B2335; font-size: 12px; }
@media (max-width: 768px) {
  .judge-header { padding: 12px 16px; flex-wrap: wrap; gap: 8px; }
  .header-left { flex-wrap: wrap; gap: 8px; }
  .header-left h2 { font-size: 1em; }
  .judge-content { padding: 0 16px; margin: 16px auto; }
  .filter-bar { padding: 12px; flex-wrap: wrap; }
  .work-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .card-img { height: 130px; }
  .card-body { padding: 10px; }
}
</style>
