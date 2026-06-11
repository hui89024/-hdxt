<template>
  <div class="admin-layout">
    <AdminSidebar ref="sidebarRef" />
    <div class="main-content">
      <div class="top-bar">
        <el-button class="menu-btn" text @click="sidebarRef?.toggle()">
          <el-icon :size="20"><Operation /></el-icon>
        </el-button>
        <span>活动配置</span>
      </div>
      <div class="page-content" v-loading="loading">
        <el-form ref="formRef" :model="form" label-width="160px" style="max-width:700px">
          <h3>基础信息</h3>
          <el-form-item label="活动名称">
            <el-input v-model="form.activity_name" />
          </el-form-item>
          <el-form-item label="主办方">
            <el-input v-model="form.organizer" />
          </el-form-item>
          <el-form-item label="活动时间">
            <el-col :span="11"><el-input v-model="form.start_time" placeholder="开始时间" /></el-col>
            <el-col :span="2" style="text-align:center">至</el-col>
            <el-col :span="11"><el-input v-model="form.end_time" placeholder="结束时间" /></el-col>
          </el-form-item>
          <el-form-item label="活动简介">
            <el-input v-model="form.description" type="textarea" :rows="3" />
          </el-form-item>
          
          <h3 style="margin-top:24px">评选阶段配置</h3>
          <el-form-item label="初评晋级比例">
            <el-input-number v-model="form.preliminary_ratio" :min="0.1" :max="1" :step="0.05" :precision="2" />
            <span style="margin-left:8px;color:#999">（如0.80表示80%晋级）</span>
          </el-form-item>
          <el-form-item label="复评晋级比例">
            <el-input-number v-model="form.semifinal_ratio" :min="0.1" :max="1" :step="0.05" :precision="2" />
          </el-form-item>
          <el-form-item label="复评基数">
            <el-radio-group v-model="form.semifinal_based_on_total">
              <el-radio :value="1">基于总上传量</el-radio>
              <el-radio :value="0">基于初评晋级量</el-radio>
            </el-radio-group>
          </el-form-item>
          
          <h3 style="margin-top:24px">奖项设置（每类作品分别计算）</h3>
          <el-alert type="info" :closable="false" style="margin-bottom:16px">
            <template #title>剪纸和五谷作画各类获奖数量相同，以下名额为单类数量。</template>
          </el-alert>
          <el-form-item label="一等奖名额">
            <el-input-number v-model="form.first_prize" :min="0" />
            <span style="margin-left:8px;color:#999">每类</span>
          </el-form-item>
          <el-form-item label="二等奖名额">
            <el-input-number v-model="form.second_prize" :min="0" />
            <span style="margin-left:8px;color:#999">每类</span>
          </el-form-item>
          <el-form-item label="三等奖名额">
            <el-input-number v-model="form.third_prize" :min="0" />
            <span style="margin-left:8px;color:#999">每类</span>
          </el-form-item>
          <el-form-item label="优秀奖名额">
            <el-input-number v-model="form.excellent_prize" :min="0" />
            <span style="margin-left:8px;color:#999">每类</span>
          </el-form-item>
          <el-form-item label="优秀奖规则">
            <el-switch v-model="form.excellent_auto" :active-value="1" :inactive-value="0" active-text="未获等级奖者自动获得" inactive-text="手动设定名额" />
          </el-form-item>
          
          <h3 style="margin-top:24px">提交规则</h3>
          <el-form-item label="作品提交">
            <el-switch v-model="form.submission_enabled" :active-value="1" :inactive-value="0" active-text="开启" inactive-text="关闭" />
            <span style="margin-left:8px;color:#999">关闭后学生端将无法提交作品</span>
          </el-form-item>
          <el-form-item label="每人最多提交">
            <el-input-number v-model="form.max_submissions_per_user" :min="1" />
            <span style="margin-left:8px;color:#999">件</span>
          </el-form-item>
          <el-form-item label="图片大小限制">
            <el-input-number v-model="form.max_image_size_mb" :min="1" :max="20" />
            <span style="margin-left:8px;color:#999">MB</span>
          </el-form-item>

          <h3 style="margin-top:24px">AI辅助评分</h3>
          <el-form-item label="功能总开关">
            <el-switch v-model="form.ai_scoring_enabled" :active-value="1" :inactive-value="0" active-text="开启" inactive-text="关闭" />
          </el-form-item>
          <el-form-item label="可用阶段">
            <el-checkbox-group v-model="aiScoringStages">
              <el-checkbox :value="1">初评</el-checkbox>
              <el-checkbox :value="2">复评</el-checkbox>
              <el-checkbox :value="3">终评</el-checkbox>
            </el-checkbox-group>
          </el-form-item>
          <el-form-item label="接口地址">
            <el-input v-model="form.ai_base_url" placeholder="如：https://api.openai.com/v1" />
          </el-form-item>
          <el-form-item label="API Key">
            <el-input v-model="form.ai_api_key" type="password" show-password placeholder="OpenAI兼容接口密钥" />
          </el-form-item>
          <el-form-item label="模型名称">
            <el-input v-model="form.ai_model" placeholder="如：gpt-4o、qwen-vl-max" />
          </el-form-item>
          <el-form-item label="系统提示词">
            <el-input
              v-model="form.ai_prompt"
              type="textarea"
              :rows="4"
              placeholder="说明评分标准、输出JSON格式和注意事项"
            />
          </el-form-item>
          
          <el-form-item>
            <el-button type="primary" @click="saveConfig" :loading="saving">保存基础配置</el-button>
          </el-form-item>
        </el-form>

        <!-- 评分维度管理 -->
        <div class="dimensions-section">
          <div class="section-header">
            <h3>评分维度管理</h3>
            <el-button type="primary" @click="addDimension"><el-icon><Plus /></el-icon> 添加维度</el-button>
          </div>
          <el-alert type="info" :closable="false" style="margin-bottom:16px">
            <template #title>
              评分维度用于评委打分时设置各评分项。适用阶段：0=通用（所有阶段都显示），1=初评，2=复评，3=终评。各维度满分之和建议为100分。
            </template>
          </el-alert>
          <div class="dim-table-wrap">
            <el-table :data="dimensions" stripe style="width:100%">
              <el-table-column prop="sort_order" label="排序" width="70">
                <template #default="{ row }">
                  <el-input-number v-model="row.sort_order" :min="0" :max="99" size="small" controls-position="right" style="width:70px" @change="updateDimension(row)" />
                </template>
              </el-table-column>
              <el-table-column prop="name" label="维度名称" min-width="150">
                <template #default="{ row }">
                  <el-input v-model="row.name" size="small" @blur="updateDimension(row)" />
                </template>
              </el-table-column>
              <el-table-column prop="max_score" label="满分" width="120">
                <template #default="{ row }">
                  <el-input-number v-model="row.max_score" :min="1" :max="100" size="small" controls-position="right" @change="updateDimension(row)" />
                </template>
              </el-table-column>
              <el-table-column prop="stage" label="适用阶段" width="150">
                <template #default="{ row }">
                  <el-select v-model="row.stage" size="small" @change="updateDimension(row)">
                    <el-option :value="0" label="通用" />
                    <el-option :value="1" label="仅初评" />
                    <el-option :value="2" label="仅复评" />
                    <el-option :value="3" label="仅终评" />
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="80">
                <template #default="{ row }">
                  <el-button type="danger" text size="small" @click="deleteDimension(row)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>
          <div class="total-bar">
            <span>通用维度满分合计：<strong :class="totalScore === 100 ? 'ok' : 'warn'">{{ totalScore }}</strong> 分</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { adminApi } from '../../api'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminSidebar from './Sidebar.vue'

const sidebarRef = ref(null)
const loading = ref(false)
const saving = ref(false)
const form = ref({})
const dimensions = ref([])
const aiScoringStages = ref([])

const totalScore = computed(() => {
  return dimensions.value
    .filter(d => d.stage === 0)
    .reduce((sum, d) => sum + (d.max_score || 0), 0)
})

onMounted(async () => {
  loading.value = true
  try {
    const [configRes, dimRes] = await Promise.all([
      adminApi.getConfig(),
      adminApi.getDimensions()
    ])
    if (configRes.code === 200) {
      form.value = configRes.data
      aiScoringStages.value = parseStages(configRes.data.ai_scoring_stages)
    }
    if (dimRes.code === 200) dimensions.value = dimRes.data
  } finally {
    loading.value = false
  }
})

watch(aiScoringStages, value => {
  form.value.ai_scoring_stages = value.join(',')
})

function parseStages(stages) {
  if (!stages) return []
  return String(stages).split(',').map(v => parseInt(v)).filter(v => !Number.isNaN(v))
}

async function saveConfig() {
  saving.value = true
  try {
    form.value.ai_scoring_stages = aiScoringStages.value.join(',')
    const res = await adminApi.saveConfig(form.value)
    if (res.code === 200) ElMessage.success('配置已保存')
    else ElMessage.error(res.msg)
  } finally {
    saving.value = false
  }
}

async function addDimension() {
  const sortOrder = dimensions.value.length > 0
    ? Math.max(...dimensions.value.map(d => d.sort_order || 0)) + 1
    : 1
  const res = await adminApi.addDimension({
    name: '新维度',
    maxScore: 10,
    sortOrder,
    stage: 0
  })
  if (res.code === 200) {
    ElMessage.success('维度已添加')
    const dimRes = await adminApi.getDimensions()
    if (dimRes.code === 200) dimensions.value = dimRes.data
  } else ElMessage.error(res.msg)
}

async function updateDimension(row) {
  const res = await adminApi.updateDimension(row.id, {
    name: row.name,
    maxScore: row.max_score,
    sortOrder: row.sort_order,
    stage: row.stage
  })
  if (res.code !== 200) ElMessage.error(res.msg)
}

async function deleteDimension(row) {
  await ElMessageBox.confirm(`确定删除维度"${row.name}"？`, '提示', { type: 'warning' })
  const res = await adminApi.deleteDimension(row.id)
  if (res.code === 200) {
    ElMessage.success('维度已删除')
    dimensions.value = dimensions.value.filter(d => d.id !== row.id)
  } else ElMessage.error(res.msg)
}
</script>

<style scoped>
.admin-layout { display: flex; min-height: 100vh; }
.main-content { flex: 1; margin-left: 220px; background: #F8F9FB; }
.top-bar { background: #fff; padding: 16px 24px; box-shadow: 0 1px 4px rgba(0,0,0,0.04); font-weight: 500; display: flex; align-items: center; gap: 12px; color: #475569; }
.menu-btn { display: none; }
.page-content { padding: 24px; }
h3 { color: #1e293b; border-left: 3px solid #4A6FA5; padding-left: 10px; margin-bottom: 16px; }
.dimensions-section { max-width: 800px; margin-top: 32px; }
.section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.section-header h3 { margin-bottom: 0; }
.total-bar { margin-top: 12px; padding: 12px 16px; background: #fff; border-radius: 8px; font-size: 14px; }
.total-bar .ok { color: #22c55e; }
.total-bar .warn { color: #F59E0B; }
@media (max-width: 768px) {
  .main-content { margin-left: 0; }
  .menu-btn { display: inline-flex; }
  .page-content { padding: 16px; }
  .page-content :deep(.el-form-item__label) { width: 110px !important; }
  .dim-table-wrap { overflow-x: auto; }
  .dimensions-section { margin-top: 24px; }
  .section-header { flex-wrap: wrap; gap: 8px; }
}
</style>
