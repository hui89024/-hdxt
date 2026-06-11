<template>
  <div class="admin-layout">
    <AdminSidebar ref="sidebarRef" />
    <div class="main-content">
      <div class="top-bar">
        <el-button class="menu-btn" text @click="sidebarRef?.toggle()">
          <el-icon :size="20"><Operation /></el-icon>
        </el-button>
        <span>评选流程控制</span>
      </div>
      <div class="page-content" v-loading="loading">
        <div class="stage-flow">
          <div class="stage-card" v-for="(stage, idx) in stages" :key="idx" 
               :class="getStageClass(idx)">
            <div class="stage-num">{{ idx + 1 }}</div>
            <div class="stage-info">
              <h3>{{ stage.name }}</h3>
              <p>{{ stage.desc }}</p>
            </div>
            <div class="stage-actions">
              <el-tag :type="getStageTagType(idx)">{{ getStageStatus(idx) }}</el-tag>
            </div>
          </div>
        </div>
        
        <el-alert type="info" :closable="false" style="margin-top:16px">
          <template #title>
            <span v-if="currentStage === 0">评选尚未开始，请点击"开启初评"按钮启动评选流程。</span>
            <span v-else-if="currentStage === 1">初评阶段进行中。请等待评委完成打分后，点击"生成初评晋级名单"。</span>
            <span v-else-if="currentStage === 2">初评已结束，晋级名单已生成。请点击"开启复评"进入下一阶段。</span>
            <span v-else-if="currentStage === 3">复评阶段进行中。请等待评委完成打分后，点击"生成复评晋级名单"。</span>
            <span v-else-if="currentStage === 4">复评已结束，晋级名单已生成。请点击"开启终评"进入下一阶段。</span>
            <span v-else-if="currentStage === 5">终评阶段进行中。请等待评委完成打分后，点击"生成获奖名单"。</span>
            <span v-else-if="currentStage === 6">评选已全部结束！可前往数据导出中心导出结果。</span>
          </template>
        </el-alert>
        
        <el-row :gutter="20" style="margin-top:24px">
          <el-col :span="14" :xs="24">
            <div class="panel">
              <h3>阶段操作</h3>
              <div class="actions">
                <div class="action-group">
                  <h4>开启阶段</h4>
                  <el-button type="primary" :disabled="currentStage !== 0" @click="startStage(1)">
                    开启初评
                  </el-button>
                  <el-button type="primary" :disabled="currentStage !== 2" @click="startStage(2)">
                    开启复评
                  </el-button>
                  <el-button type="primary" :disabled="currentStage !== 4" @click="startStage(3)">
                    开启终评
                  </el-button>
                </div>
                
                <el-divider />
                
                <div class="action-group">
                  <h4>生成名单</h4>
                  <el-button type="success" :disabled="currentStage !== 1" @click="promote(1)">
                    生成初评晋级名单
                  </el-button>
                  <el-button type="success" :disabled="currentStage !== 3" @click="promote(2)">
                    生成复评晋级名单
                  </el-button>
                  <el-button type="success" :disabled="currentStage !== 5" @click="promote(3)">
                    生成获奖名单
                  </el-button>
                </div>
                
                <el-divider />
                
                <div class="action-group">
                  <h4>流程控制</h4>
                  <el-button type="warning" :disabled="currentStage === 0" @click="rollback">
                    回退一步
                  </el-button>
                  <el-button type="danger" :disabled="currentStage === 0" @click="reset">
                    重置流程
                  </el-button>
                </div>
              </div>
            </div>
          </el-col>
          
          <el-col :span="10" :xs="24">
            <div class="panel mobile-mt">
              <h3>评委打分进度</h3>
              <div v-if="progress.length > 0">
                <div class="progress-item" v-for="p in progress" :key="p.judgeId">
                  <div class="progress-header">
                    <span>{{ p.judgeName }} <el-tag size="small" :type="judgeTypeTagType(p.judgeType)">{{ judgeTypeLabel(p.judgeType) }}</el-tag></span>
                    <span>{{ p.scored }}/{{ p.total }}</span>
                  </div>
                  <el-progress :percentage="p.progress" :status="p.progress === 100 ? 'success' : ''" />
                </div>
              </div>
              <el-empty v-else description="暂无评委" :image-size="60" />
              <el-button style="margin-top:12px" @click="loadProgress">刷新进度</el-button>
            </div>
          </el-col>
        </el-row>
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
const currentStage = ref(0)
const progress = ref([])

const judgeTypeLabels = { 0: '未分配', 1: '初评评委', 2: '复评评委', 3: '终评评委' }
const judgeTypeTagTypes = { 0: 'info', 1: 'success', 2: 'warning', 3: 'danger' }
function judgeTypeLabel(t) { return judgeTypeLabels[t] || '未分配' }
function judgeTypeTagType(t) { return judgeTypeTagTypes[t] || 'info' }

const stages = [
  { name: '初评', desc: '所有作品参与，按配置比例晋级' },
  { name: '复评', desc: '初评晋级作品参与，按配置比例晋级' },
  { name: '终评', desc: '复评晋级作品参与，评选等级奖项' }
]

function getStageClass(idx) {
  const cs = currentStage.value
  if (idx === 0) return { active: cs === 1, completed: cs >= 2 }
  if (idx === 1) return { active: cs === 3, completed: cs >= 4 }
  if (idx === 2) return { active: cs === 5, completed: cs >= 6 }
  return {}
}

function getStageTagType(idx) {
  const cls = getStageClass(idx)
  if (cls.completed) return 'success'
  if (cls.active) return 'warning'
  return 'info'
}

function getStageStatus(idx) {
  const cls = getStageClass(idx)
  if (cls.completed) return '已完成'
  if (cls.active) return '进行中'
  return '未开始'
}

async function loadConfig() {
  const res = await adminApi.getConfig()
  if (res.code === 200) currentStage.value = res.data.current_stage
}

async function loadProgress() {
  const res = await adminApi.scoringProgress()
  if (res.code === 200) progress.value = res.data
}

async function startStage(stage) {
  const stageName = ['', '初评', '复评', '终评'][stage]
  await ElMessageBox.confirm(`确定开启${stageName}阶段？`, '提示', { type: 'warning' })
  const res = await adminApi.startStage({ stage })
  if (res.code === 200) {
    ElMessage.success(res.msg)
    await loadConfig()
    await loadProgress()
  } else ElMessage.error(res.msg)
}

async function promote(stage) {
  const stageName = ['', '初评', '复评', '终评'][stage]
  const actionName = stage === 3 ? '生成获奖名单' : `生成${stageName}晋级名单`
  await ElMessageBox.confirm(`确定${actionName}？此操作将根据当前评分自动筛选。`, '提示', { type: 'warning' })
  const res = await adminApi.promote({ stage })
  if (res.code === 200) {
    ElMessage.success(res.msg)
    await loadConfig()
    await loadProgress()
  } else ElMessage.error(res.msg)
}

async function rollback() {
  const prevStageName = getPrevStageName()
  await ElMessageBox.confirm(
    `确定回退到"${prevStageName}"？此操作将撤销当前阶段的所有操作。`,
    '回退确认',
    { type: 'warning', confirmButtonText: '确定回退', cancelButtonText: '取消' }
  )
  const res = await adminApi.rollbackStage()
  if (res.code === 200) {
    ElMessage.success(res.msg)
    await loadConfig()
    await loadProgress()
  } else ElMessage.error(res.msg)
}

async function reset() {
  await ElMessageBox.confirm(
    '确定重置整个评选流程？此操作将清除所有评分记录、获奖信息，所有作品回到待初评状态。此操作不可撤销！',
    '重置确认',
    { type: 'error', confirmButtonText: '确定重置', cancelButtonText: '取消' }
  )
  const res = await adminApi.resetStage()
  if (res.code === 200) {
    ElMessage.success(res.msg)
    await loadConfig()
    await loadProgress()
  } else ElMessage.error(res.msg)
}

function getPrevStageName() {
  const names = {
    1: '未开始', 2: '初评进行中', 3: '初评结束',
    4: '复评进行中', 5: '复评结束', 6: '终评进行中'
  }
  return names[currentStage.value] || '上一阶段'
}

onMounted(async () => {
  loading.value = true
  try {
    await loadConfig()
    await loadProgress()
  } finally { loading.value = false }
})
</script>

<style scoped>
.admin-layout { display: flex; min-height: 100vh; }
.main-content { flex: 1; margin-left: 220px; background: #F8F9FB; }
.top-bar { background: #fff; padding: 16px 24px; box-shadow: 0 1px 4px rgba(0,0,0,0.04); font-weight: 500; display: flex; align-items: center; gap: 12px; color: #475569; }
.menu-btn { display: none; }
.page-content { padding: 24px; }
.stage-flow { display: flex; gap: 16px; }
.stage-card {
  flex: 1; background: #fff; border-radius: 12px; padding: 20px;
  display: flex; align-items: center; gap: 16px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.04); border: 2px solid transparent; transition: all 0.3s;
}
.stage-card.active { border-color: #F59E0B; }
.stage-card.completed { border-color: #22c55e; }
.stage-num {
  width: 48px; height: 48px; border-radius: 50%; background: #e2e8f0;
  display: flex; align-items: center; justify-content: center;
  font-size: 1.4em; font-weight: bold; color: #94a3b8; flex-shrink: 0;
}
.stage-card.active .stage-num { background: #F59E0B; color: #fff; }
.stage-card.completed .stage-num { background: #22c55e; color: #fff; }
.stage-info { flex: 1; min-width: 0; }
.stage-info h3 { font-size: 16px; margin-bottom: 4px; }
.stage-info p { color: #94a3b8; font-size: 13px; }
.panel { background: #fff; border-radius: 12px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.04); }
.panel h3 { margin-bottom: 16px; font-size: 16px; color: #1e293b; }
.actions { display: flex; flex-direction: column; gap: 8px; }
.action-group h4 { font-size: 14px; color: #64748b; margin-bottom: 8px; }
.action-group { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
.progress-item { margin-bottom: 12px; }
.progress-header { display: flex; justify-content: space-between; margin-bottom: 4px; font-size: 14px; }
@media (max-width: 768px) {
  .main-content { margin-left: 0; }
  .menu-btn { display: inline-flex; }
  .page-content { padding: 16px; }
  .stage-flow { flex-direction: column; gap: 12px; }
  .stage-card { padding: 16px; gap: 12px; }
  .stage-num { width: 40px; height: 40px; font-size: 1.2em; }
  .stage-info h3 { font-size: 14px; }
  .mobile-mt { margin-top: 16px; }
  .panel { padding: 16px; }
  .action-group { gap: 8px; }
  .action-group .el-button { font-size: 13px; }
}
</style>
