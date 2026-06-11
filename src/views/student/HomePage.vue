<template>
  <div class="home-page">
    <div class="hero">
      <img src="@/assets/hero-bg.jpg" alt="banner" class="hero-img" />
      <div class="hero-overlay"></div>
      <div class="hero-content">
        <h1>非遗巧剪融科创，五谷藏韵赤子心</h1>
        <p>校园非遗文化活动作品评选系统</p>
        <div class="hero-actions">
          <el-button v-if="submissionEnabled" type="primary" size="large" @click="$router.push('/submit')">
            <el-icon><Upload /></el-icon> 提交作品
          </el-button>
          <el-tag v-else type="info" size="large" effect="dark">作品提交暂未开放</el-tag>
          <el-button size="large" @click="$router.push('/query')">
            <el-icon><Search /></el-icon> 查询结果
          </el-button>
          <el-button size="large" @click="$router.push('/results')">
            <el-icon><Trophy /></el-icon> 公示榜
          </el-button>
        </div>
      </div>
    </div>
    
    <div class="features">
      <div class="feature-card" @click="submissionEnabled && $router.push('/submit')" :class="{ disabled: !submissionEnabled }">
        <el-icon :size="48" :color="submissionEnabled ? '#D4514E' : '#ccc'"><Upload /></el-icon>
        <h3>作品提交</h3>
        <p v-if="submissionEnabled">上传你的剪纸或五谷作画作品，获取专属编号</p>
        <p v-else style="color:#e6a23c">暂未开放</p>
      </div>
      <div class="feature-card" @click="$router.push('/query')">
        <el-icon :size="48" color="#4A6FA5"><Search /></el-icon>
        <h3>状态查询</h3>
        <p>通过作品编号或姓名查询评选进度</p>
      </div>
      <div class="feature-card" @click="$router.push('/results')">
        <el-icon :size="48" color="#D97706"><Trophy /></el-icon>
        <h3>结果公示</h3>
        <p>查看各阶段晋级与获奖名单</p>
      </div>
    </div>
    
    <div class="admin-entry">
      <el-button text @click="$router.push('/login')">
        <el-icon><Setting /></el-icon> 管理员/评委入口
      </el-button>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { worksApi } from '../../api'

const submissionEnabled = ref(true)

onMounted(async () => {
  try {
    const res = await worksApi.submitStatus()
    if (res.code === 200) submissionEnabled.value = res.data.enabled
  } catch { /* ignore */ }
})
</script>

<style scoped>
.home-page { min-height: 100vh; background: #FAFAF8; }
.hero {
  position: relative; overflow: hidden;
  min-height: 320px; max-height: 560px;
}
.hero-img {
  width: 100%; height: 100%; display: block; object-fit: cover; object-position: center;
}
.hero-overlay {
  position: absolute; inset: 0;
  background: linear-gradient(180deg, rgba(30,20,20,0.18) 0%, rgba(155,35,53,0.42) 40%, rgba(212,81,78,0.58) 100%);
}
.hero-content { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; text-align: center; color: #fff; padding: 0 24px 48px; }
.hero-content h1 { font-size: 2.2em; margin-bottom: 8px; text-shadow: 1px 2px 8px rgba(0,0,0,0.4); letter-spacing: 4px; font-weight: 700; }
.hero-content p { font-size: 1.1em; opacity: 0.92; margin-bottom: 28px; text-shadow: 1px 1px 4px rgba(0,0,0,0.3); }
.hero-actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
.hero-actions .el-button { border-radius: 24px; font-weight: 500; }
.features {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px;
  max-width: 960px; margin: -36px auto 0; padding: 0 24px; position: relative; z-index: 1;
}
.feature-card {
  background: #fff; border-radius: 16px; padding: 36px 20px; text-align: center;
  box-shadow: 0 4px 20px rgba(0,0,0,0.06); cursor: pointer; transition: all 0.3s;
  border: 1px solid rgba(0,0,0,0.04);
}
.feature-card:hover { transform: translateY(-4px); box-shadow: 0 12px 32px rgba(0,0,0,0.1); }
.feature-card.disabled { opacity: 0.7; cursor: not-allowed; }
.feature-card.disabled:hover { transform: none; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
.feature-card h3 { margin: 14px 0 8px; font-size: 1.15em; color: #1e293b; font-weight: 600; }
.feature-card p { color: #64748b; font-size: 0.88em; line-height: 1.5; }
.admin-entry { text-align: center; padding: 36px 16px; color: #94a3b8; }
@media (max-width: 768px) {
  .hero { min-height: 260px; }
  .hero-img { height: 100%; }
  .hero-content { padding: 0 16px 28px; justify-content: flex-end; }
  .hero-content h1 { font-size: 1.3em; letter-spacing: 2px; }
  .hero-content p { font-size: 0.95em; margin-bottom: 16px; }
  .hero-actions { gap: 8px; }
  .hero-actions .el-button { font-size: 14px; padding: 8px 18px; }
  .features { grid-template-columns: 1fr; margin-top: -24px; gap: 12px; padding: 0 16px; }
  .feature-card { padding: 24px 16px; }
  .feature-card h3 { font-size: 1.05em; }
  .admin-entry { padding: 24px 16px; }
}
</style>
