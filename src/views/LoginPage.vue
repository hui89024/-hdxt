<template>
  <div class="login-page">
    <div class="login-card">
      <h2>系统登录</h2>
      <p class="subtitle">管理员与评委入口</p>
      <el-form ref="formRef" :model="form" :rules="rules" @submit.prevent="handleLogin">
        <el-form-item prop="username">
          <el-input v-model="form.username" placeholder="用户名" prefix-icon="User" size="large" />
        </el-form-item>
        <el-form-item prop="password">
          <el-input v-model="form.password" type="password" placeholder="密码" prefix-icon="Lock" size="large" show-password />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleLogin" :loading="loading" size="large" style="width:100%">
            登 录
          </el-button>
        </el-form-item>
      </el-form>
      <el-button text @click="$router.push('/')"><el-icon><ArrowLeft /></el-icon> 返回首页</el-button>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { authApi } from '../api'
import { useUserStore } from '../stores/user'
import { ElMessage } from 'element-plus'

const router = useRouter()
const userStore = useUserStore()
const formRef = ref()
const loading = ref(false)

const form = ref({ username: '', password: '' })
const rules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

async function handleLogin() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  
  loading.value = true
  try {
    const res = await authApi.login(form.value)
    if (res.code === 200) {
      userStore.setLogin(res.data)
      ElMessage.success('登录成功')
      const role = res.data.user.role
      if (['superadmin', 'admin'].includes(role)) {
        router.push('/admin')
      } else if (role === 'judge') {
        router.push('/judge')
      } else {
        router.push('/')
      }
    } else {
      ElMessage.error(res.msg)
    }
  } catch (e) {
    ElMessage.error('登录失败')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh; display: flex; align-items: center; justify-content: center;
  background: linear-gradient(135deg, #9B2335 0%, #D4514E 100%);
  padding: 20px;
}
.login-card {
  background: #fff; border-radius: 20px; padding: 48px 40px; width: 400px;
  box-shadow: 0 24px 64px rgba(0,0,0,0.2);
}
.login-card h2 { text-align: center; font-size: 1.6em; color: #1e293b; margin-bottom: 4px; font-weight: 700; }
.subtitle { text-align: center; color: #94a3b8; margin-bottom: 32px; }
@media (max-width: 768px) {
  .login-card { width: 100%; max-width: 380px; padding: 32px 24px; border-radius: 16px; }
  .login-card h2 { font-size: 1.3em; }
}
</style>
