<template>
  <div class="results-page">
    <div class="page-header">
      <el-button text @click="$router.push('/')"><el-icon><ArrowLeft /></el-icon> 返回首页</el-button>
      <h2>结果公示</h2>
      <el-button text class="refresh-btn" @click="loadData" :loading="loading">
        <el-icon><Refresh /></el-icon> 刷新
      </el-button>
    </div>
    
    <div class="results-container" v-loading="loading">
      <!-- 未开始 -->
      <el-alert v-if="data.currentStage === 0" title="评选尚未开始，请耐心等待" type="info" :closable="false" show-icon />
      
      <!-- 初评进行中 -->
      <el-alert v-else-if="data.currentStage === 1" title="初评正在进行中，请等待初评结果公布" type="warning" :closable="false" show-icon />
      
      <!-- 有结果可展示 -->
      <template v-else>
        <el-tabs v-model="activeTab" @tab-change="onTabChange">
          <!-- 初评晋级名单 -->
          <el-tab-pane label="初评晋级名单" name="preliminary" v-if="data.currentStage >= 2">
            <div class="stage-section">
              <div class="stage-info">
                <el-tag type="info" size="large">初评晋级作品共 {{ data.preliminary.length }} 件</el-tag>
              </div>
              <div class="work-grid">
                <div class="work-card" v-for="work in data.preliminary" :key="work.work_code">
                  <el-image :src="work.image_url" fit="cover" class="card-img" :preview-src-list="[work.image_url]" />
                  <div class="card-body">
                    <span class="code">{{ work.work_code }}</span>
                    <p>{{ work.work_type === 1 ? '剪纸' : '五谷作画' }} · {{ work.authors }}</p>
                    <p class="cls">{{ work.class_name }}</p>
                    <el-tag v-if="work.preliminary_score" type="info" size="small">初评: {{ work.preliminary_score }}分</el-tag>
                  </div>
                </div>
              </div>
              <el-empty v-if="data.preliminary.length === 0" description="暂无晋级作品" />
            </div>
          </el-tab-pane>
          
          <!-- 复评进行中 -->
          <el-tab-pane v-if="data.currentStage === 3" name="semiScoring" disabled>
            <template #label>
              <span>复评进行中...</span>
            </template>
            <el-alert title="复评正在进行中，结果即将公布" type="warning" :closable="false" show-icon />
          </el-tab-pane>
          
          <!-- 复评晋级名单 -->
          <el-tab-pane label="复评晋级名单" name="semifinal" v-if="data.currentStage >= 4">
            <div class="stage-section">
              <div class="stage-info">
                <el-tag type="warning" size="large">复评晋级作品共 {{ data.semifinal.length }} 件</el-tag>
              </div>
              <div class="work-grid">
                <div class="work-card" v-for="work in data.semifinal" :key="work.work_code">
                  <el-image :src="work.image_url" fit="cover" class="card-img" :preview-src-list="[work.image_url]" />
                  <div class="card-body">
                    <span class="code">{{ work.work_code }}</span>
                    <p>{{ work.work_type === 1 ? '剪纸' : '五谷作画' }} · {{ work.authors }}</p>
                    <p class="cls">{{ work.class_name }}</p>
                    <div class="score-tags">
                      <el-tag v-if="work.preliminary_score" type="info" size="small">初评: {{ work.preliminary_score }}</el-tag>
                      <el-tag v-if="work.semifinal_score" type="warning" size="small">复评: {{ work.semifinal_score }}</el-tag>
                    </div>
                  </div>
                </div>
              </div>
              <el-empty v-if="data.semifinal.length === 0" description="暂无晋级作品" />
            </div>
          </el-tab-pane>
          
          <!-- 终评进行中 -->
          <el-tab-pane v-if="data.currentStage === 5" name="finalScoring" disabled>
            <template #label>
              <span>终评进行中...</span>
            </template>
            <el-alert title="终评正在进行中，获奖名单即将公布" type="warning" :closable="false" show-icon />
          </el-tab-pane>
          
          <!-- 获奖名单 -->
          <el-tab-pane label="获奖名单" name="final" v-if="data.currentStage >= 6">
            <div class="stage-section">
              <div v-for="awardGroup in awardGroups" :key="awardGroup.name" class="award-group">
                <h3 class="award-title" :class="awardGroup.cls">
                  {{ awardGroup.name }}（{{ awardGroup.works.length }}名）
                </h3>
                <div class="work-grid">
                  <div class="work-card award" :class="awardGroup.cls" v-for="work in awardGroup.works" :key="work.work_code">
                    <el-image :src="work.image_url" fit="cover" class="card-img" :preview-src-list="[work.image_url]" />
                    <div class="card-body">
                      <el-tag :type="awardGroup.tagType" size="small">{{ work.award }}</el-tag>
                      <span class="code">{{ work.work_code }}</span>
                      <p>{{ work.work_type === 1 ? '剪纸' : '五谷作画' }} · {{ work.authors }}</p>
                      <p class="cls">{{ work.class_name }}</p>
                      <div class="score-tags">
                        <el-tag v-if="work.final_score" type="success" size="small">终评: {{ work.final_score }}分</el-tag>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <el-empty v-if="data.final.length === 0" description="暂无获奖作品" />
            </div>
          </el-tab-pane>
        </el-tabs>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { worksApi } from '../../api'

const loading = ref(false)
const activeTab = ref('preliminary')
const data = ref({ currentStage: 0, preliminary: [], semifinal: [], final: [] })

let refreshTimer = null

const awardGroups = computed(() => {
  const groups = {}
  data.value.final.forEach(w => {
    if (!groups[w.award]) groups[w.award] = []
    groups[w.award].push(w)
  })
  const order = ['一等奖', '二等奖', '三等奖', '优秀奖']
  const clsMap = { '一等奖': 'first', '二等奖': 'second', '三等奖': 'third', '优秀奖': 'excellent' }
  const tagMap = { '一等奖': 'danger', '二等奖': 'warning', '三等奖': '', '优秀奖': 'info' }
  return order.filter(k => groups[k]).map(k => ({
    name: k, works: groups[k], cls: clsMap[k], tagType: tagMap[k]
  }))
})

function onTabChange() {
  // Tab切换时不需要额外操作，数据已加载
}

async function loadData() {
  loading.value = true
  try {
    const res = await worksApi.publicResults()
    if (res.code === 200) {
      data.value = res.data
      // 自动切换到最新可用tab
      if (data.value.currentStage >= 6) activeTab.value = 'final'
      else if (data.value.currentStage >= 4) activeTab.value = 'semifinal'
      else if (data.value.currentStage >= 2) activeTab.value = 'preliminary'
    }
  } catch (e) {
    console.error('Load results error:', e)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadData()
  // 每30秒自动刷新数据
  refreshTimer = setInterval(loadData, 30000)
})

onUnmounted(() => {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
})
</script>

<style scoped>
.results-page { min-height: 100vh; background: #FAFAF8; }
.page-header {
  background: linear-gradient(135deg, #9B2335 0%, #D4514E 100%); color: #fff;
  padding: 16px 24px; display: flex; align-items: center; gap: 16px;
  box-shadow: 0 2px 12px rgba(155,35,53,0.2);
}
.page-header .el-button { color: #fff; }
.page-header h2 { font-size: 1.2em; flex: 1; }
.refresh-btn { margin-left: auto; }
.results-container { max-width: 1200px; margin: 24px auto; padding: 0 24px; }
.stage-info { margin-bottom: 16px; }
.work-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 20px; }
.work-card {
  background: #fff; border-radius: 12px; overflow: hidden;
  box-shadow: 0 2px 12px rgba(0,0,0,0.05); transition: transform 0.2s;
}
.work-card:hover { transform: translateY(-4px); }
.card-img { width: 100%; height: 180px; }
.card-body { padding: 12px; }
.card-body .code { font-family: monospace; color: #9B2335; font-size: 12px; }
.card-body h4 { margin: 4px 0; font-size: 15px; }
.card-body p { color: #64748b; font-size: 13px; margin: 2px 0; }
.card-body .cls { color: #94a3b8; font-size: 12px; }
.card-body .score-tags { margin-top: 6px; display: flex; gap: 6px; }
.award-group { margin-bottom: 32px; }
.award-title { padding: 8px 16px; border-radius: 8px; margin-bottom: 16px; }
.award-title.first { background: linear-gradient(135deg, #D97706, #F59E0B); color: #fff; }
.award-title.second { background: linear-gradient(135deg, #6B7280, #9CA3AF); color: #fff; }
.award-title.third { background: linear-gradient(135deg, #B45309, #D97706); color: #fff; }
.award-title.excellent { background: #f0fdf4; color: #166534; }
.work-card.award.first { border: 2px solid #F59E0B; }
.work-card.award.second { border: 2px solid #9CA3AF; }
.work-card.award.third { border: 2px solid #D97706; }
@media (max-width: 768px) {
  .page-header { padding: 12px 16px; gap: 10px; }
  .results-container { padding: 0 16px; margin: 16px auto; }
  .work-grid { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; }
  .card-img { height: 140px; }
  .card-body { padding: 10px; }
  .card-body h4 { font-size: 14px; }
  .award-title { font-size: 14px; padding: 6px 12px; }
}
</style>
