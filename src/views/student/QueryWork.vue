<template>
  <div class="query-page">
    <div class="page-header">
      <el-button text @click="$router.push('/')"><el-icon><ArrowLeft /></el-icon> 返回首页</el-button>
      <h2>作品查询</h2>
    </div>
    
    <div class="query-container">
      <el-form :inline="true" :model="queryForm" class="query-form">
        <el-form-item label="作品编号">
          <el-input v-model="queryForm.workCode" placeholder="如：JS-2026-0001" clearable />
        </el-form-item>
        <el-form-item label="作者姓名">
          <el-input v-model="queryForm.authorName" placeholder="输入姓名" clearable />
        </el-form-item>
        <el-form-item label="班级">
          <el-input v-model="queryForm.className" placeholder="输入班级" clearable />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="doQuery"><el-icon><Search /></el-icon> 查询</el-button>
        </el-form-item>
      </el-form>
      
      <div class="results" v-if="results.length > 0">
        <div class="result-card" v-for="work in results" :key="work.id">
          <div class="card-image">
            <el-image :src="work.image_url" fit="cover" style="width:160px;height:120px;border-radius:8px" :preview-src-list="[work.image_url]" />
          </div>
          <div class="card-info">
            <div class="card-title">
              <span class="work-code">{{ work.work_code }}</span>
              <el-tag :type="statusType(work.status)">{{ statusLabel(work.status) }}</el-tag>
              <el-tag v-if="work.award" type="danger" effect="dark">{{ work.award }}</el-tag>
            </div>
            <p><strong>类型：</strong>{{ work.work_type === 1 ? '剪纸作品' : '五谷作画作品' }}</p>
            <p><strong>作者：</strong>{{ work.authors }}</p>
            <p><strong>班级：</strong>{{ work.class_name }}</p>
            <div class="scores" v-if="work.preliminary_score > 0 || work.semifinal_score > 0 || work.final_score > 0">
              <el-tag v-if="work.preliminary_score > 0" type="info">初评: {{ work.preliminary_score }}</el-tag>
              <el-tag v-if="work.semifinal_score > 0" type="warning">复评: {{ work.semifinal_score }}</el-tag>
              <el-tag v-if="work.final_score > 0" type="success">终评: {{ work.final_score }}</el-tag>
            </div>
          </div>
        </div>
      </div>
      
      <el-empty v-else-if="queried" description="未找到匹配的作品" />
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { worksApi } from '../../api'

const queryForm = ref({ workCode: '', authorName: '', className: '' })
const results = ref([])
const queried = ref(false)

const statusMap = {
  0: '待初评', 1: '初评中', 2: '初评晋级', 3: '初评淘汰',
  4: '复评中', 5: '复评晋级', 6: '复评淘汰', 7: '终评中', 8: '获奖'
}
const statusTypeMap = {
  0: 'info', 1: '', 2: 'success', 3: 'danger',
  4: '', 5: 'success', 6: 'warning', 7: '', 8: 'success'
}

function statusLabel(s) { return statusMap[s] || '未知' }
function statusType(s) { return statusTypeMap[s] || 'info' }

async function doQuery() {
  const { workCode, authorName, className } = queryForm.value
  if (!workCode && !authorName && !className) return
  
  const res = await worksApi.query({ workCode, authorName, className })
  if (res.code === 200) {
    results.value = res.data
    queried.value = true
  }
}
</script>

<style scoped>
.query-page { min-height: 100vh; background: #FAFAF8; }
.page-header {
  background: linear-gradient(135deg, #9B2335 0%, #D4514E 100%); color: #fff;
  padding: 16px 24px; display: flex; align-items: center; gap: 16px;
  box-shadow: 0 2px 12px rgba(155,35,53,0.2);
}
.page-header .el-button { color: #fff; }
.page-header h2 { font-size: 1.2em; }
.query-container { max-width: 900px; margin: 24px auto; padding: 0 24px; }
.query-form { background: #fff; padding: 24px; border-radius: 12px; box-shadow: 0 2px 12px rgba(0,0,0,0.05); }
.result-card {
  display: flex; gap: 20px; background: #fff; border-radius: 12px;
  padding: 20px; margin-top: 16px; box-shadow: 0 2px 12px rgba(0,0,0,0.05);
}
.card-info { flex: 1; }
.card-title { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.work-code { font-family: monospace; color: #9B2335; font-weight: bold; }
.card-info h3 { margin: 4px 0 8px; }
.card-info p { color: #64748b; font-size: 14px; margin: 4px 0; }
.scores { margin-top: 8px; display: flex; gap: 8px; }
@media (max-width: 768px) {
  .result-card { flex-direction: column; }
  .query-container { padding: 0 16px; margin: 16px auto; }
  .query-form { padding: 16px; }
  .query-form :deep(.el-form-item) { display: block; margin-bottom: 12px; margin-right: 0; }
  .card-image .el-image { width: 100% !important; height: 180px !important; }
}
</style>
