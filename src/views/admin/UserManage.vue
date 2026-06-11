<template>
  <div class="admin-layout">
    <AdminSidebar ref="sidebarRef" />
    <div class="main-content">
      <div class="top-bar">
        <el-button class="menu-btn" text @click="sidebarRef?.toggle()">
          <el-icon :size="20"><Operation /></el-icon>
        </el-button>
        <span>用户管理</span>
      </div>
      <div class="page-content">
        <div class="toolbar">
          <el-button type="primary" @click="showAddDialog = true"><el-icon><Plus /></el-icon> 添加用户</el-button>
          <el-button @click="showBatchDialog = true"><el-icon><Upload /></el-icon> 批量导入评委</el-button>
        </div>
        
        <div class="table-wrap">
          <el-table :data="users" stripe style="width:100%" v-loading="loading">
            <el-table-column prop="id" label="ID" width="60" />
            <el-table-column prop="username" label="用户名" width="140" />
            <el-table-column prop="name" label="姓名" width="120" />
            <el-table-column prop="role" label="角色" width="100">
              <template #default="{ row }">
                <el-tag :type="roleTagType(row.role)">{{ roleLabel(row.role) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="judge_type" label="评委类型" width="120">
              <template #default="{ row }">
                <el-tag v-if="row.role === 'judge'" :type="judgeTypeTagType(row.judge_type)">{{ judgeTypeLabel(row.judge_type) }}</el-tag>
                <span v-else style="color:#999">-</span>
              </template>
            </el-table-column>
            <el-table-column label="AI辅助评分" width="160">
              <template #default="{ row }">
                <template v-if="row.role === 'judge'">
                  <el-tag :type="row.ai_scoring_enabled ? 'success' : 'info'" size="small">
                    {{ row.ai_scoring_enabled ? aiStageLabel(row.ai_scoring_stages) : '未开通' }}
                  </el-tag>
                </template>
                <span v-else style="color:#999">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="created_at" label="创建时间" width="180" />
            <el-table-column label="操作" width="260">
              <template #default="{ row }">
                <el-button v-if="row.role === 'judge'" type="primary" text size="small" @click="editJudgeType(row)">修改类型</el-button>
                <el-button v-if="row.role === 'judge'" type="primary" text size="small" @click="editAiPermission(row)">AI权限</el-button>
                <el-button v-if="row.role !== 'superadmin'" type="danger" text size="small" @click="deleteUser(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
        
        <!-- Add User Dialog -->
        <el-dialog v-model="showAddDialog" title="添加用户" width="460px">
          <el-form :model="addForm" label-width="80px">
            <el-form-item label="用户名"><el-input v-model="addForm.username" /></el-form-item>
            <el-form-item label="姓名"><el-input v-model="addForm.name" /></el-form-item>
            <el-form-item label="角色">
              <el-select v-model="addForm.role" @change="onRoleChange">
                <el-option label="管理员" value="admin" />
                <el-option label="评委" value="judge" />
              </el-select>
            </el-form-item>
            <el-form-item v-if="addForm.role === 'judge'" label="评委类型">
              <el-select v-model="addForm.judgeType">
                <el-option :value="1" label="初评评委" />
                <el-option :value="2" label="复评评委" />
                <el-option :value="3" label="终评评委" />
              </el-select>
            </el-form-item>
            <template v-if="addForm.role === 'judge'">
              <el-form-item label="AI辅助">
                <el-switch v-model="addForm.aiScoringEnabled" :active-value="1" :inactive-value="0" active-text="开通" inactive-text="关闭" />
              </el-form-item>
              <el-form-item v-if="addForm.aiScoringEnabled" label="AI阶段">
                <el-checkbox-group v-model="addForm.aiScoringStages">
                  <el-checkbox :value="1">初评</el-checkbox>
                  <el-checkbox :value="2">复评</el-checkbox>
                  <el-checkbox :value="3">终评</el-checkbox>
                </el-checkbox-group>
              </el-form-item>
            </template>
            <el-form-item label="密码"><el-input v-model="addForm.password" placeholder="默认123456" /></el-form-item>
          </el-form>
          <template #footer>
            <el-button @click="showAddDialog = false">取消</el-button>
            <el-button type="primary" @click="addUser">确定</el-button>
          </template>
        </el-dialog>

        <!-- Edit AI Permission Dialog -->
        <el-dialog v-model="showAiDialog" title="AI辅助评分权限" width="440px">
          <el-form :model="aiForm" label-width="90px">
            <el-form-item label="姓名">
              <span>{{ aiForm.name }}</span>
            </el-form-item>
            <el-form-item label="AI辅助">
              <el-switch v-model="aiForm.enabled" :active-value="1" :inactive-value="0" active-text="开通" inactive-text="关闭" />
            </el-form-item>
            <el-form-item v-if="aiForm.enabled" label="允许阶段">
              <el-checkbox-group v-model="aiForm.stages">
                <el-checkbox :value="1">初评</el-checkbox>
                <el-checkbox :value="2">复评</el-checkbox>
                <el-checkbox :value="3">终评</el-checkbox>
              </el-checkbox-group>
            </el-form-item>
          </el-form>
          <template #footer>
            <el-button @click="showAiDialog = false">取消</el-button>
            <el-button type="primary" @click="saveAiPermission">确定</el-button>
          </template>
        </el-dialog>

        <!-- Edit Judge Type Dialog -->
        <el-dialog v-model="showEditTypeDialog" title="修改评委类型" width="400px">
          <el-form :model="editTypeForm" label-width="80px">
            <el-form-item label="姓名">
              <span>{{ editTypeForm.name }}</span>
            </el-form-item>
            <el-form-item label="评委类型">
              <el-select v-model="editTypeForm.judgeType">
                <el-option :value="1" label="初评评委" />
                <el-option :value="2" label="复评评委" />
                <el-option :value="3" label="终评评委" />
              </el-select>
            </el-form-item>
          </el-form>
          <template #footer>
            <el-button @click="showEditTypeDialog = false">取消</el-button>
            <el-button type="primary" @click="saveJudgeType">确定</el-button>
          </template>
        </el-dialog>
        
        <!-- Batch Import Dialog -->
        <el-dialog v-model="showBatchDialog" title="批量导入评委" width="560px">
          <el-form :model="batchForm" label-width="80px" style="margin-bottom:12px">
            <el-form-item label="评委类型">
              <el-select v-model="batchForm.judgeType">
                <el-option :value="1" label="初评评委" />
                <el-option :value="2" label="复评评委" />
                <el-option :value="3" label="终评评委" />
              </el-select>
            </el-form-item>
          </el-form>
          <p style="color:#999;margin-bottom:12px">每行一个评委，格式：姓名,用户名（用户名可选，留空自动生成）</p>
          <el-input v-model="batchText" type="textarea" :rows="8" placeholder="张三&#10;李四,judge_lisi&#10;王五" />
          <template #footer>
            <el-button @click="showBatchDialog = false">取消</el-button>
            <el-button type="primary" @click="batchImport">导入</el-button>
          </template>
        </el-dialog>
        
        <!-- Batch Result Dialog -->
        <el-dialog v-model="showBatchResult" title="导入结果" width="560px">
          <el-alert type="success" :closable="false" :title="`成功创建 ${batchResults.length} 个评委账号`" style="margin-bottom:16px" />
          <div class="table-wrap">
            <el-table :data="batchResults" max-height="400">
              <el-table-column prop="name" label="姓名" />
              <el-table-column prop="username" label="用户名" />
              <el-table-column prop="password" label="密码" />
              <el-table-column label="类型" width="100">
                <template #default="{ row }">{{ judgeTypeLabel(row.judgeType) }}</template>
              </el-table-column>
            </el-table>
          </div>
          <template #footer>
            <el-button type="primary" @click="showBatchResult = false">确定</el-button>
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
const users = ref([])
const showAddDialog = ref(false)
const showEditTypeDialog = ref(false)
const showAiDialog = ref(false)
const showBatchDialog = ref(false)
const showBatchResult = ref(false)
const batchResults = ref([])
const batchText = ref('')

const addForm = ref({ username: '', name: '', role: 'judge', password: '', judgeType: 1, aiScoringEnabled: 0, aiScoringStages: [] })
const editTypeForm = ref({ id: null, name: '', judgeType: 1 })
const aiForm = ref({ id: null, name: '', enabled: 0, stages: [] })
const batchForm = ref({ judgeType: 1 })

const roleMap = { superadmin: '超级管理员', admin: '管理员', judge: '评委', user: '普通用户' }
const roleTagMap = { superadmin: 'danger', admin: 'warning', judge: '', user: 'info' }
function roleLabel(r) { return roleMap[r] || r }
function roleTagType(r) { return roleTagMap[r] || 'info' }

const judgeTypeLabels = { 0: '未分配', 1: '初评评委', 2: '复评评委', 3: '终评评委' }
const judgeTypeTagTypes = { 0: 'info', 1: 'success', 2: 'warning', 3: 'danger' }
function judgeTypeLabel(t) { return judgeTypeLabels[t] || '未分配' }
function judgeTypeTagType(t) { return judgeTypeTagTypes[t] || 'info' }

function parseStages(stages) {
  if (!stages) return []
  return String(stages).split(',').map(v => parseInt(v)).filter(v => !Number.isNaN(v))
}

function aiStageLabel(stages) {
  const labels = parseStages(stages).map(stage => ['','初评','复评','终评'][stage]).filter(Boolean)
  return labels.length ? labels.join('、') : '未配置阶段'
}

function onRoleChange(role) {
  if (role !== 'judge') addForm.value.judgeType = 0
}

async function loadUsers() {
  loading.value = true
  try {
    const res = await adminApi.getUsers()
    if (res.code === 200) users.value = res.data
  } finally { loading.value = false }
}

async function addUser() {
  const data = { ...addForm.value }
  data.aiScoringStages = (data.aiScoringStages || []).join(',')
  if (data.role !== 'judge') delete data.judgeType
  const res = await adminApi.createUser(data)
  if (res.code === 200) {
    ElMessage.success(res.msg)
    showAddDialog.value = false
    addForm.value = { username: '', name: '', role: 'judge', password: '', judgeType: 1, aiScoringEnabled: 0, aiScoringStages: [] }
    loadUsers()
  } else ElMessage.error(res.msg)
}

function editJudgeType(row) {
  editTypeForm.value = { id: row.id, name: row.name, judgeType: row.judge_type || 1 }
  showEditTypeDialog.value = true
}

async function saveJudgeType() {
  const { id, judgeType } = editTypeForm.value
  const res = await adminApi.updateUser(id, { judgeType })
  if (res.code === 200) {
    ElMessage.success('评委类型已更新')
    showEditTypeDialog.value = false
    loadUsers()
  } else ElMessage.error(res.msg)
}

function editAiPermission(row) {
  aiForm.value = {
    id: row.id,
    name: row.name,
    enabled: row.ai_scoring_enabled || 0,
    stages: parseStages(row.ai_scoring_stages)
  }
  showAiDialog.value = true
}

async function saveAiPermission() {
  const res = await adminApi.updateUser(aiForm.value.id, {
    aiScoringEnabled: aiForm.value.enabled,
    aiScoringStages: aiForm.value.stages.join(',')
  })
  if (res.code === 200) {
    ElMessage.success('AI辅助评分权限已更新')
    showAiDialog.value = false
    loadUsers()
  } else ElMessage.error(res.msg)
}

async function batchImport() {
  const lines = batchText.value.trim().split('\n').filter(l => l.trim())
  if (lines.length === 0) return ElMessage.warning('请输入评委信息')
  
  const judges = lines.map(line => {
    const parts = line.split(',').map(s => s.trim())
    return { name: parts[0], username: parts[1] || '', judgeType: batchForm.value.judgeType }
  })
  
  const res = await adminApi.batchCreateJudges({ judges })
  if (res.code === 200) {
    batchResults.value = res.data
    showBatchResult.value = true
    showBatchDialog.value = false
    batchText.value = ''
    loadUsers()
  } else ElMessage.error(res.msg)
}

async function deleteUser(row) {
  await ElMessageBox.confirm(`确定删除用户 ${row.name}？`, '提示', { type: 'warning' })
  const res = await adminApi.deleteUser(row.id)
  if (res.code === 200) { ElMessage.success('已删除'); loadUsers() }
  else ElMessage.error(res.msg)
}

onMounted(loadUsers)
</script>

<style scoped>
.admin-layout { display: flex; min-height: 100vh; }
.main-content { flex: 1; margin-left: 220px; background: #F8F9FB; }
.top-bar { background: #fff; padding: 16px 24px; box-shadow: 0 1px 4px rgba(0,0,0,0.04); font-weight: 500; display: flex; align-items: center; gap: 12px; color: #475569; }
.menu-btn { display: none; }
.page-content { padding: 24px; }
.toolbar { margin-bottom: 16px; }
.table-wrap { overflow-x: auto; }
@media (max-width: 768px) {
  .main-content { margin-left: 0; }
  .menu-btn { display: inline-flex; }
  .page-content { padding: 16px; }
}
</style>
