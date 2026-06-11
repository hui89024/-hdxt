<template>
  <div class="judge-layout">
    <div class="judge-header">
      <div class="header-left">
        <el-button text style="color:#fff" @click="$router.push('/judge')"><el-icon><ArrowLeft /></el-icon> 返回</el-button>
        <h2>打分记录</h2>
      </div>
    </div>
    
    <div class="records-content" v-loading="loading">
      <div class="filter-bar">
        <el-radio-group v-model="filterStage" @change="loadRecords">
          <el-radio-button :value="0">全部</el-radio-button>
          <el-radio-button :value="1">初评</el-radio-button>
          <el-radio-button :value="2">复评</el-radio-button>
          <el-radio-button :value="3">终评</el-radio-button>
        </el-radio-group>
      </div>
      
      <el-table :data="records" stripe>
        <el-table-column label="作品" width="90">
          <template #default="{ row }">
            <el-image v-if="row.imageUrl" :src="row.imageUrl" fit="cover" style="width:60px;height:60px;border-radius:4px" :preview-src-list="[row.imageUrl]" :z-index="9999" />
            <span v-else style="color:#999">-</span>
          </template>
        </el-table-column>
        <el-table-column prop="stage" label="阶段" width="80">
          <template #default="{ row }">{{ ['', '初评', '复评', '终评'][row.stage] }}</template>
        </el-table-column>
        <el-table-column prop="score" label="总分" width="80" />
        <el-table-column label="各维度" min-width="200">
          <template #default="{ row }">
            <div class="dim-scores" v-if="parseDimScores(row.dimension_scores)">
              <el-tag v-for="(val, key) in parseDimScores(row.dimension_scores)" :key="key" size="small" style="margin:2px">
                {{ getDimName(key) }}: {{ val }}
              </el-tag>
            </div>
            <span v-else style="color:#999">-</span>
          </template>
        </el-table-column>
        <el-table-column prop="comment" label="评语" min-width="120" />
        <el-table-column prop="create_time" label="时间" width="160" />
      </el-table>
      
      <el-empty v-if="records.length === 0 && !loading" description="暂无打分记录" />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { judgeApi, adminApi } from '../../api'

const loading = ref(false)
const records = ref([])
const filterStage = ref(0)
const dimMap = ref({})

function parseDimScores(ds) {
  if (!ds) return null
  try {
    const obj = typeof ds === 'string' ? JSON.parse(ds) : ds
    if (Object.keys(obj).length === 0) return null
    return obj
  } catch {
    return null
  }
}

function getDimName(key) {
  return dimMap.value[key] || `维度${key}`
}

async function loadRecords() {
  loading.value = true
  try {
    const params = {}
    if (filterStage.value > 0) params.stage = filterStage.value
    const res = await judgeApi.myScores(params)
    if (res.code === 200) records.value = res.data
  } finally { loading.value = false }
}

async function loadDimensions() {
  try {
    const res = await adminApi.getDimensions()
    if (res.code === 200) {
      const map = {}
      res.data.forEach(d => { map[d.id] = d.name })
      dimMap.value = map
    }
  } catch { /* ignore */ }
}

onMounted(() => {
  loadDimensions()
  loadRecords()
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
.records-content { max-width: 1100px; margin: 24px auto; padding: 0 24px; }
.filter-bar { margin-bottom: 16px; }
.dim-scores { display: flex; flex-wrap: wrap; gap: 2px; }
@media (max-width: 768px) {
  .judge-header { padding: 12px 16px; }
  .header-left h2 { font-size: 1em; }
  .records-content { padding: 0 16px; margin: 16px auto; }
  .filter-bar { overflow-x: auto; }
  .records-content :deep(.el-table) { font-size: 13px; }
}
</style>
