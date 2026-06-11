<template>
  <div class="admin-layout">
    <AdminSidebar ref="sidebarRef" />
    <div class="main-content">
      <div class="top-bar">
        <el-button class="menu-btn" text @click="sidebarRef?.toggle()">
          <el-icon :size="20"><Operation /></el-icon>
        </el-button>
        <span>作品管理</span>
      </div>
      <div class="page-content">
        <div class="toolbar">
          <el-input v-model="keyword" placeholder="搜索作品名称/编号/作者/班级" style="width:300px" clearable @clear="loadWorks" @keyup.enter="loadWorks">
            <template #append><el-button @click="loadWorks"><el-icon><Search /></el-icon></el-button></template>
          </el-input>
          <el-select v-model="filterType" placeholder="作品类型" clearable style="width:140px;margin-left:12px" @change="loadWorks">
            <el-option label="剪纸" :value="1" /><el-option label="五谷作画" :value="2" />
          </el-select>
          <el-select v-model="filterStatus" placeholder="状态" clearable style="width:140px;margin-left:12px" @change="loadWorks">
            <el-option v-for="(label, val) in statusMap" :key="val" :label="label" :value="parseInt(val)" />
          </el-select>
        </div>
        
        <div class="table-wrap">
          <el-table :data="works" stripe v-loading="loading" @selection-change="onSelectionChange">
            <el-table-column type="selection" width="40" />
            <el-table-column prop="work_code" label="编号" width="130" />
            <el-table-column prop="work_type" label="类型" width="90">
              <template #default="{ row }">{{ row.work_type === 1 ? '剪纸' : '五谷作画' }}</template>
            </el-table-column>
            <el-table-column prop="authors" label="作者" width="120" />
            <el-table-column prop="class_name" label="班级" width="180" />
            <el-table-column prop="status" label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="statusTagType(row.status)" size="small">{{ statusMap[row.status] }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="preliminary_score" label="初评分" width="80" />
            <el-table-column prop="semifinal_score" label="复评分" width="80" />
            <el-table-column prop="final_score" label="终评分" width="80" />
            <el-table-column prop="award" label="奖项" width="80">
              <template #default="{ row }">
                <el-tag v-if="row.award" type="danger" size="small">{{ row.award }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="200" fixed="right">
              <template #default="{ row }">
                <el-button text type="primary" size="small" @click="editWork(row)">编辑</el-button>
                <el-button text type="primary" size="small" @click="viewWork(row)">详情</el-button>
                <el-button text type="danger" size="small" @click="deleteWork(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
        
        <div class="pagination">
          <el-pagination v-model:current-page="page" :page-size="pageSize" :total="total" layout="total, prev, pager, next" @current-change="loadWorks" />
        </div>
        
        <!-- Detail Dialog -->
        <el-dialog v-model="showDetail" title="作品详情" width="700px">
          <template v-if="currentWork">
            <el-row :gutter="20">
              <el-col :span="10" :xs="24">
                <el-image :src="currentWork.image_url" fit="contain" style="width:100%;max-height:400px;border-radius:8px" :preview-src-list="[currentWork.image_url]" />
              </el-col>
              <el-col :span="14" :xs="24">
                <el-descriptions :column="1" border>
                  <el-descriptions-item label="作品编号">{{ currentWork.work_code }}</el-descriptions-item>
                  <el-descriptions-item label="类型">{{ currentWork.work_type === 1 ? '剪纸' : '五谷作画' }}</el-descriptions-item>
                  <el-descriptions-item label="作者">{{ currentWork.authors }}</el-descriptions-item>
                  <el-descriptions-item label="班级">{{ currentWork.class_name }}</el-descriptions-item>
                  <el-descriptions-item label="简介">{{ currentWork.introduction || '无' }}</el-descriptions-item>
                  <el-descriptions-item label="状态">{{ statusMap[currentWork.status] }}</el-descriptions-item>
                  <el-descriptions-item label="初评得分">{{ currentWork.preliminary_score || '-' }}</el-descriptions-item>
                  <el-descriptions-item label="复评得分">{{ currentWork.semifinal_score || '-' }}</el-descriptions-item>
                  <el-descriptions-item label="终评得分">{{ currentWork.final_score || '-' }}</el-descriptions-item>
                  <el-descriptions-item label="奖项">{{ currentWork.award || '-' }}</el-descriptions-item>
                </el-descriptions>
              </el-col>
            </el-row>
            <h4 style="margin:16px 0 8px">评委打分详情</h4>
            <template v-if="currentWork.scores?.length">
              <div class="table-wrap">
                <el-table :data="currentWork.scores" stripe size="small">
                  <el-table-column prop="judge_name" label="评委" />
                  <el-table-column prop="stage" label="阶段">
                    <template #default="{ row }">{{ ['', '初评', '复评', '终评'][row.stage] }}</template>
                  </el-table-column>
                  <el-table-column prop="score" label="总分" />
                  <el-table-column label="各维度得分" min-width="200">
                    <template #default="{ row }">
                      <div class="dim-scores" v-if="parseDimScores(row.dimension_scores)">
                        <el-tag v-for="(val, key) in parseDimScores(row.dimension_scores)" :key="key" size="small" style="margin:2px">
                          {{ getDimName(key) }}: {{ val }}
                        </el-tag>
                      </div>
                      <span v-else style="color:#999">-</span>
                    </template>
                  </el-table-column>
                  <el-table-column prop="comment" label="评语" />
                </el-table>
              </div>
            </template>
            <el-empty v-else description="暂无打分记录" :image-size="60" />
          </template>
        </el-dialog>

        <!-- Edit Dialog -->
        <el-dialog v-model="showEdit" title="编辑作品" width="600px" @close="onEditClose">
          <el-form v-if="editForm" :model="editForm" label-width="80px">
            <el-form-item label="作品编号">
              <el-input :model-value="editForm.work_code" disabled />
            </el-form-item>
            <el-form-item label="作品类型">
              <el-input :model-value="editForm.work_type === 1 ? '剪纸' : '五谷作画'" disabled />
            </el-form-item>
            <el-form-item label="作品名称">
              <el-input v-model="editForm.work_name" placeholder="请输入作品名称" />
            </el-form-item>
            <el-form-item label="作者">
              <el-input v-model="editForm.authors" placeholder="请输入作者" />
            </el-form-item>
            <el-form-item label="班级">
              <el-input v-model="editForm.class_name" placeholder="请输入班级" />
            </el-form-item>
            <el-form-item label="作品简介">
              <el-input v-model="editForm.introduction" type="textarea" :rows="3" placeholder="请输入作品简介" />
            </el-form-item>
            <el-form-item label="作品图片">
              <el-image v-if="editForm.image_url" :src="editForm.image_url" fit="contain" style="width:200px;max-height:200px;border-radius:8px" :preview-src-list="[editForm.image_url]" />
            </el-form-item>
          </el-form>
          <template #footer>
            <el-button @click="showEdit = false">取消</el-button>
            <el-button type="primary" :loading="saving" @click="saveEdit">保存</el-button>
          </template>
        </el-dialog>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { adminApi } from '../../api'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminSidebar from './Sidebar.vue'

const sidebarRef = ref(null)
const loading = ref(false)
const works = ref([])
const keyword = ref('')
const filterType = ref(null)
const filterStatus = ref(null)
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)
const showDetail = ref(false)
const currentWork = ref(null)
const selectedRows = ref([])
const dimMap = ref({})
const showEdit = ref(false)
const editForm = ref(null)
const saving = ref(false)

function parseDimScores(ds) {
  if (!ds) return null
  try {
    const obj = typeof ds === 'string' ? JSON.parse(ds) : ds
    if (Object.keys(obj).length === 0) return null
    return obj
  } catch { return null }
}

function getDimName(key) {
  return dimMap.value[key] || `维度${key}`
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

const statusMap = {
  0: '待初评', 1: '初评中', 2: '初评晋级', 3: '初评淘汰',
  4: '复评中', 5: '复评晋级', 6: '复评淘汰', 7: '终评中', 8: '获奖'
}
const statusTagMap = {
  0: 'info', 1: '', 2: 'success', 3: 'danger',
  4: '', 5: 'success', 6: 'warning', 7: '', 8: 'success'
}
function statusTagType(s) { return statusTagMap[s] || 'info' }

async function loadWorks() {
  loading.value = true
  try {
    const res = await adminApi.getWorks({
      keyword: keyword.value || undefined,
      workType: filterType.value || undefined,
      status: filterStatus.value !== null && filterStatus.value !== '' ? filterStatus.value : undefined,
      page: page.value,
      pageSize: pageSize.value
    })
    if (res.code === 200) {
      works.value = res.data.list
      total.value = res.data.total
    }
  } finally { loading.value = false }
}

async function viewWork(row) {
  const res = await adminApi.getWork(row.id)
  if (res.code === 200) {
    currentWork.value = res.data
    showDetail.value = true
  }
}

async function editWork(row) {
  const res = await adminApi.getWork(row.id)
  if (res.code === 200) {
    editForm.value = {
      id: res.data.id,
      work_code: res.data.work_code,
      work_type: res.data.work_type,
      work_name: res.data.work_name || '',
      authors: res.data.authors,
      class_name: res.data.class_name,
      introduction: res.data.introduction || '',
      image_url: res.data.image_url
    }
    showEdit.value = true
  }
}

function onEditClose() {
  editForm.value = null
}

async function saveEdit() {
  if (!editForm.value) return
  saving.value = true
  try {
    const res = await adminApi.updateWork(editForm.value.id, {
      authors: editForm.value.authors,
      className: editForm.value.class_name,
      introduction: editForm.value.introduction
    })
    if (res.code === 200) {
      ElMessage.success('修改成功')
      showEdit.value = false
      loadWorks()
    } else {
      ElMessage.error(res.msg || '修改失败')
    }
  } finally {
    saving.value = false
  }
}

async function deleteWork(row) {
  await ElMessageBox.confirm(`确定删除作品"${row.work_code}"？`, '提示', { type: 'warning' })
  const res = await adminApi.deleteWork(row.id)
  if (res.code === 200) { ElMessage.success('已删除'); loadWorks() }
}

function onSelectionChange(rows) { selectedRows.value = rows }

onMounted(() => {
  loadDimensions()
  loadWorks()
})
</script>

<style scoped>
.admin-layout { display: flex; min-height: 100vh; }
.main-content { flex: 1; margin-left: 220px; background: #F8F9FB; }
.top-bar { background: #fff; padding: 16px 24px; box-shadow: 0 1px 4px rgba(0,0,0,0.04); font-weight: 500; display: flex; align-items: center; gap: 12px; color: #475569; }
.menu-btn { display: none; }
.page-content { padding: 24px; }
.toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.toolbar .el-input { width: 300px; }
.pagination { margin-top: 16px; display: flex; justify-content: flex-end; }
.dim-scores { display: flex; flex-wrap: wrap; gap: 2px; }
.table-wrap { overflow-x: auto; }
@media (max-width: 768px) {
  .main-content { margin-left: 0; }
  .menu-btn { display: inline-flex; }
  .page-content { padding: 16px; }
  .toolbar .el-input { width: 100%; }
  .toolbar .el-select { width: 48% !important; margin-left: 0 !important; }
  .pagination { justify-content: center; }
  .pagination :deep(.el-pagination) { flex-wrap: wrap; justify-content: center; }
}
</style>
