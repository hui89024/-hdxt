<template>
  <div class="admin-layout">
    <AdminSidebar ref="sidebarRef" />
    <div class="main-content">
      <div class="top-bar">
        <el-button class="menu-btn" text @click="sidebarRef?.toggle()">
          <el-icon :size="20"><Operation /></el-icon>
        </el-button>
        <span>欢迎，{{ userStore.user?.name }}</span>
      </div>
      
      <div class="dashboard" v-loading="loading">
        <el-row :gutter="20">
          <el-col :span="6" :xs="12" :sm="12">
            <div class="stat-card" style="border-left:4px solid #4A6FA5">
              <div class="stat-num">{{ stats.total }}</div>
              <div class="stat-label">作品总数</div>
            </div>
          </el-col>
          <el-col :span="6" :xs="12" :sm="12">
            <div class="stat-card" style="border-left:4px solid #9B2335">
              <div class="stat-num">{{ stats.jsCount }}</div>
              <div class="stat-label">剪纸作品</div>
            </div>
          </el-col>
          <el-col :span="6" :xs="12" :sm="12">
            <div class="stat-card" style="border-left:4px solid #D97706">
              <div class="stat-num">{{ stats.wgCount }}</div>
              <div class="stat-label">五谷作画</div>
            </div>
          </el-col>
          <el-col :span="6" :xs="12" :sm="12">
            <div class="stat-card" style="border-left:4px solid #22c55e">
              <div class="stat-num">{{ stageLabel }}</div>
              <div class="stat-label">当前阶段</div>
            </div>
          </el-col>
        </el-row>
        
        <el-row :gutter="20" style="margin-top:20px">
          <el-col :span="12" :xs="24">
            <div class="panel">
              <h3>各状态作品数量</h3>
              <div class="status-list">
                <div class="status-item" v-for="(label, key) in statusLabels" :key="key">
                  <span>{{ label }}</span>
                  <el-tag>{{ stats.statusCounts?.[key] || 0 }}</el-tag>
                </div>
              </div>
            </div>
          </el-col>
          <el-col :span="12" :xs="24">
            <div class="panel" style="margin-top:20px; margin-top-lg:0">
              <h3>快捷操作</h3>
              <div class="quick-actions">
                <el-button @click="$router.push('/admin/config')">配置活动参数</el-button>
                <el-button @click="$router.push('/admin/stage')">管理评选流程</el-button>
                <el-button @click="$router.push('/admin/users')">管理评委</el-button>
                <el-button @click="$router.push('/admin/works')">管理作品</el-button>
              </div>
            </div>
          </el-col>
        </el-row>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { adminApi } from '../../api'
import { useUserStore } from '../../stores/user'
import { useRouter } from 'vue-router'
import AdminSidebar from './Sidebar.vue'

const userStore = useUserStore()
const router = useRouter()
const sidebarRef = ref(null)
const loading = ref(false)
const stats = ref({ total: 0, jsCount: 0, wgCount: 0, currentStage: 0, statusCounts: {} })

const stageLabels = ['未开始', '初评中', '等待复评', '复评中', '等待终评', '终评中', '已结束']
const stageLabel = computed(() => stageLabels[stats.value.currentStage] || '未知')
const statusLabels = {
  pending: '待初评', prelimScoring: '初评中', prelimPromoted: '初评晋级', prelimOut: '初评淘汰',
  semiScoring: '复评中', semiPromoted: '复评晋级', semiOut: '复评淘汰',
  finalScoring: '终评中', awarded: '获奖'
}

function logout() {
  userStore.logout()
  router.push('/')
}

onMounted(async () => {
  loading.value = true
  try {
    const res = await adminApi.stats()
    if (res.code === 200) stats.value = res.data
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.admin-layout { display: flex; min-height: 100vh; }
.main-content { flex: 1; margin-left: 220px; background: #F8F9FB; }
.top-bar {
  background: #fff; padding: 16px 24px; box-shadow: 0 1px 4px rgba(0,0,0,0.04);
  display: flex; align-items: center; gap: 12px; color: #475569; font-weight: 500;
}
.menu-btn { display: none; }
.dashboard { padding: 24px; }
.stat-card {
  background: #fff; border-radius: 12px; padding: 20px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.04); transition: transform 0.2s;
}
.stat-card:hover { transform: translateY(-2px); }
.stat-num { font-size: 2em; font-weight: bold; color: #1e293b; }
.stat-label { color: #94a3b8; font-size: 14px; margin-top: 4px; }
.panel {
  background: #fff; border-radius: 12px; padding: 20px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.04);
}
.panel h3 { margin-bottom: 16px; font-size: 16px; color: #1e293b; }
.status-list { display: flex; flex-direction: column; gap: 12px; }
.status-item { display: flex; justify-content: space-between; align-items: center; }
.quick-actions { display: flex; flex-direction: column; gap: 12px; }
@media (max-width: 768px) {
  .main-content { margin-left: 0; }
  .menu-btn { display: inline-flex; }
  .dashboard { padding: 16px; }
  .stat-card { padding: 14px; }
  .stat-num { font-size: 1.5em; }
  .panel { padding: 16px; }
  .panel[style*="margin-top:20px"] { margin-top: 16px !important; }
}
</style>
