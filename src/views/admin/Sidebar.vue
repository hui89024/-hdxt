<template>
  <!-- Mobile overlay -->
  <div class="sidebar-overlay" v-if="mobileOpen" @click="mobileOpen = false"></div>
  
  <!-- Sidebar -->
  <div class="sidebar" :class="{ 'mobile-open': mobileOpen }">
    <div class="logo">
      <h3>评选管理后台</h3>
      <el-button class="close-btn" text style="color:#cbd5e1" @click="mobileOpen = false" v-if="isMobile">
        <el-icon :size="20"><Close /></el-icon>
      </el-button>
    </div>
    <el-menu :default-active="$route.path" router background-color="#1E293B" text-color="#cbd5e1" active-text-color="#F59E0B" @select="onMenuSelect">
      <el-menu-item index="/admin"><el-icon><DataAnalysis /></el-icon><span>仪表盘</span></el-menu-item>
      <el-menu-item index="/admin/config"><el-icon><Setting /></el-icon><span>活动配置</span></el-menu-item>
      <el-menu-item index="/admin/users"><el-icon><User /></el-icon><span>用户管理</span></el-menu-item>
      <el-menu-item index="/admin/works"><el-icon><Picture /></el-icon><span>作品管理</span></el-menu-item>
      <el-menu-item index="/admin/stage"><el-icon><Flag /></el-icon><span>评选控制</span></el-menu-item>
      <el-menu-item index="/admin/export"><el-icon><Download /></el-icon><span>数据导出</span></el-menu-item>
    </el-menu>
    <div class="sidebar-footer">
      <el-button text style="color:#cbd5e1" @click="logout"><el-icon><SwitchButton /></el-icon> 退出登录</el-button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, defineExpose } from 'vue'
import { useUserStore } from '../../stores/user'
import { useRouter } from 'vue-router'

const userStore = useUserStore()
const router = useRouter()
const mobileOpen = ref(false)
const windowWidth = ref(window.innerWidth)
const isMobile = computed(() => windowWidth.value <= 768)

function onResize() { windowWidth.value = window.innerWidth }
function logout() { userStore.logout(); router.push('/') }
function onMenuSelect() { if (isMobile.value) mobileOpen.value = false }
function toggle() { mobileOpen.value = !mobileOpen.value }

onMounted(() => window.addEventListener('resize', onResize))
onUnmounted(() => window.removeEventListener('resize', onResize))

defineExpose({ toggle, isMobile })
</script>

<style scoped>
.sidebar {
  width: 220px; background: linear-gradient(180deg, #1E293B 0%, #0F172A 100%);
  display: flex; flex-direction: column;
  position: fixed; top: 0; left: 0; bottom: 0; z-index: 100;
  transition: transform 0.3s ease;
  box-shadow: 2px 0 16px rgba(0,0,0,0.12);
}
.logo {
  padding: 24px 20px; text-align: center; color: #F59E0B;
  border-bottom: 1px solid rgba(255,255,255,0.06);
  display: flex; align-items: center; justify-content: center; gap: 8px;
}
.logo h3 { font-size: 15px; flex: 1; font-weight: 600; letter-spacing: 1px; }
.close-btn { flex-shrink: 0; }
.sidebar-footer { margin-top: auto; padding: 16px; border-top: 1px solid rgba(255,255,255,0.06); }
.sidebar-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 99;
  backdrop-filter: blur(2px);
}
@media (max-width: 768px) {
  .sidebar { transform: translateX(-100%); }
  .sidebar.mobile-open { transform: translateX(0); }
}
</style>
