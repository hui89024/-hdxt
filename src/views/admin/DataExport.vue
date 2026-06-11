<template>
  <div class="admin-layout">
    <AdminSidebar ref="sidebarRef" />
    <div class="main-content">
      <div class="top-bar">
        <el-button class="menu-btn" text @click="sidebarRef?.toggle()">
          <el-icon :size="20"><Operation /></el-icon>
        </el-button>
        <span>数据导出</span>
      </div>
      <div class="page-content">
        <el-row :gutter="20">
          <el-col :span="12" :xs="24">
            <div class="panel">
              <h3>导出作品数据</h3>
              <el-form label-width="100px">
                <el-form-item label="作品类型">
                  <el-select v-model="exportForm.workType" placeholder="全部" clearable style="width:100%">
                    <el-option label="剪纸" :value="1" /><el-option label="五谷作画" :value="2" />
                  </el-select>
                </el-form-item>
                <el-form-item label="作品状态">
                  <el-select v-model="exportForm.status" placeholder="全部" clearable style="width:100%">
                    <el-option v-for="(label, val) in statusMap" :key="val" :label="label" :value="parseInt(val)" />
                  </el-select>
                </el-form-item>
                <el-form-item label="奖项筛选">
                  <el-select v-model="exportForm.award" placeholder="全部" clearable style="width:100%">
                    <el-option label="一等奖" value="一等奖" />
                    <el-option label="二等奖" value="二等奖" />
                    <el-option label="三等奖" value="三等奖" />
                    <el-option label="优秀奖" value="优秀奖" />
                  </el-select>
                </el-form-item>
                <el-form-item>
                  <el-button type="primary" @click="exportData" :loading="exporting">导出数据</el-button>
                </el-form-item>
              </el-form>
            </div>
          </el-col>
          
          <el-col :span="12" :xs="24">
            <div class="panel mobile-mt">
              <h3>快捷导出</h3>
              <div class="quick-exports">
                <el-button @click="quickExport('preliminary')">初评晋级名单</el-button>
                <el-button @click="quickExport('semifinal')">复评晋级名单</el-button>
                <el-button @click="quickExport('awarded')">获奖名单</el-button>
                <el-button @click="quickExport('all')">全部作品数据</el-button>
              </div>
            </div>
            
            <div class="panel mobile-mt" style="margin-top:20px">
              <h3>导出预览</h3>
              <template v-if="previewData.length">
                <div class="table-wrap">
                  <el-table :data="previewData" stripe max-height="400" size="small">
                    <el-table-column v-for="col in previewColumns" :key="col" :prop="col" :label="col" min-width="100" />
                  </el-table>
                </div>
                <el-button type="success" style="margin-top:12px" @click="downloadExcel">
                  <el-icon><Download /></el-icon> 下载 Excel 文件
                </el-button>
              </template>
              <el-empty v-else description="选择条件后导出预览" :image-size="60" />
            </div>
          </el-col>
        </el-row>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { adminApi } from '../../api'
import { ElMessage } from 'element-plus'
import AdminSidebar from './Sidebar.vue'

const sidebarRef = ref(null)
const statusMap = { 0: '待初评', 1: '初评晋级', 2: '初评淘汰', 3: '复评晋级', 4: '复评淘汰', 5: '获奖' }
const exporting = ref(false)
const previewData = ref([])
const exportForm = ref({ workType: null, status: null, award: null })

const previewColumns = computed(() => {
  if (previewData.value.length === 0) return []
  return Object.keys(previewData.value[0])
})

async function exportData() {
  exporting.value = true
  try {
    const params = {}
    if (exportForm.value.workType) params.workType = exportForm.value.workType
    if (exportForm.value.status !== null && exportForm.value.status !== '') params.status = exportForm.value.status
    if (exportForm.value.award) params.award = exportForm.value.award
    
    const res = await adminApi.exportWorks(params)
    if (res.code === 200) {
      previewData.value = res.data
      if (res.data.length === 0) ElMessage.info('没有匹配的数据')
    }
  } finally { exporting.value = false }
}

async function quickExport(type) {
  exporting.value = true
  try {
    const params = {}
    if (type === 'preliminary') { params.status = 1 }
    else if (type === 'semifinal') { params.status = 3 }
    else if (type === 'awarded') { params.status = 5 }
    
    const res = await adminApi.exportWorks(params)
    if (res.code === 200) {
      previewData.value = res.data
      ElMessage.success(`已加载 ${res.data.length} 条数据`)
    }
  } finally { exporting.value = false }
}

function downloadExcel() {
  if (previewData.value.length === 0) return
  
  const headers = previewColumns.value
  let csv = '\uFEFF' + headers.join(',') + '\n'
  previewData.value.forEach(row => {
    csv += headers.map(h => `"${(row[h] ?? '').toString().replace(/"/g, '""')}"`).join(',') + '\n'
  })
  
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `评选数据_${new Date().toLocaleDateString()}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
  ElMessage.success('文件已下载')
}
</script>

<style scoped>
.admin-layout { display: flex; min-height: 100vh; }
.main-content { flex: 1; margin-left: 220px; background: #F8F9FB; }
.top-bar { background: #fff; padding: 16px 24px; box-shadow: 0 1px 4px rgba(0,0,0,0.04); font-weight: 500; display: flex; align-items: center; gap: 12px; color: #475569; }
.menu-btn { display: none; }
.page-content { padding: 24px; }
.panel { background: #fff; border-radius: 12px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.04); }
.panel h3 { margin-bottom: 16px; font-size: 16px; color: #1e293b; }
.quick-exports { display: flex; flex-direction: column; gap: 12px; }
.table-wrap { overflow-x: auto; }
@media (max-width: 768px) {
  .main-content { margin-left: 0; }
  .menu-btn { display: inline-flex; }
  .page-content { padding: 16px; }
  .panel { padding: 16px; }
  .mobile-mt { margin-top: 16px !important; }
}
</style>
