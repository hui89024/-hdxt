<template>
  <div class="submit-page">
    <div class="page-header">
      <el-button text @click="$router.push('/')"><el-icon><ArrowLeft /></el-icon> 返回首页</el-button>
      <h2>作品提交</h2>
    </div>
    
    <div class="form-container" v-if="submissionEnabled">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px" size="large">
        <el-form-item label="作品类型" prop="workType">
          <el-radio-group v-model="form.workType">
            <el-radio :value="1">剪纸作品</el-radio>
            <el-radio :value="2">五谷作画作品</el-radio>
          </el-radio-group>
        </el-form-item>
        
        <el-form-item label="作者名称" prop="authors">
          <el-input v-model="form.authors" placeholder="多人请用逗号分隔，如：张三,李四" />
        </el-form-item>
        
        <el-form-item label="作者班级" prop="className">
          <el-input v-model="form.className" placeholder="请填写全称，如：2024级信息安全技术应用2班" />
        </el-form-item>
        
        <el-form-item label="作品简介">
          <el-input v-model="form.introduction" type="textarea" :rows="3" placeholder="可选，100字以内" maxlength="100" show-word-limit />
        </el-form-item>
        
        <el-form-item label="作品图片" prop="image">
          <el-upload
            ref="uploadRef"
            class="image-uploader"
            :auto-upload="false"
            :limit="1"
            accept=".jpg,.jpeg,.png"
            :on-change="handleFileChange"
            :on-remove="handleFileRemove"
            list-type="picture"
          >
            <el-button type="primary"><el-icon><Plus /></el-icon> 选择图片</el-button>
            <template #tip>
              <div class="upload-tip">支持 JPG/PNG 格式，大小不超过{{ maxImageSizeMb }}MB</div>
            </template>
          </el-upload>
        </el-form-item>
        
        <el-form-item>
          <el-button type="primary" @click="submitForm" :loading="submitting" style="width: 100%">
            提交作品
          </el-button>
        </el-form-item>
      </el-form>
    </div>
    
    <div class="form-container" v-else>
      <el-result icon="warning" title="作品提交暂未开放" sub-title="请联系管理员开启作品提交功能">
        <template #extra>
          <el-button type="primary" @click="$router.push('/')">返回首页</el-button>
        </template>
      </el-result>
    </div>
    
    <el-dialog v-model="showSuccess" title="提交成功" width="400px" :close-on-click-modal="false">
      <div class="success-content">
        <el-icon :size="64" color="#67C23A"><SuccessFilled /></el-icon>
        <h3>作品提交成功！</h3>
        <p>您的作品编号为：</p>
        <div class="work-code">{{ submittedCode }}</div>
        <p class="tip">请妥善保存此编号，用于查询评选结果</p>
      </div>
      <template #footer>
        <el-button @click="showSuccess = false; resetForm()">继续提交</el-button>
        <el-button type="primary" @click="$router.push('/query')">查询结果</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { worksApi } from '../../api'
import { ElMessage } from 'element-plus'

const formRef = ref()
const uploadRef = ref()
const submitting = ref(false)
const showSuccess = ref(false)
const submittedCode = ref('')
const imageFile = ref(null)
const submissionEnabled = ref(true)
const maxImageSizeMb = ref(5)

onMounted(async () => {
  try {
    const res = await worksApi.submitStatus()
    if (res.code === 200) {
      submissionEnabled.value = res.data.enabled
      maxImageSizeMb.value = res.data.maxImageSizeMb || 5
    }
  } catch { /* ignore */ }
})

const form = ref({
  workType: null,
  authors: '',
  className: '',
  introduction: ''
})

const rules = {
  workType: [{ required: true, message: '请选择作品类型', trigger: 'change' }],
  authors: [{ required: true, message: '请输入作者名称', trigger: 'blur' }],
  className: [{ required: true, message: '请输入作者班级', trigger: 'blur' }]
}

function handleFileChange(file) {
  if (file.size > maxImageSizeMb.value * 1024 * 1024) {
    ElMessage.error(`图片大小不能超过${maxImageSizeMb.value}MB`)
    uploadRef.value?.handleRemove(file)
    return false
  }
  imageFile.value = file.raw
}

function handleFileRemove() {
  imageFile.value = null
}

async function submitForm() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (!imageFile.value) {
    ElMessage.warning('请上传作品图片')
    return
  }
  
  submitting.value = true
  try {
    const formData = new FormData()
    formData.append('image', imageFile.value)
    formData.append('workType', form.value.workType)
    formData.append('workName', '')
    formData.append('authors', form.value.authors)
    formData.append('className', form.value.className)
    formData.append('introduction', form.value.introduction)
    
    const res = await worksApi.submit(formData)
    if (res.code === 200) {
      submittedCode.value = res.data.workCode
      showSuccess.value = true
    } else {
      ElMessage.error(res.msg)
    }
  } catch (e) {
    ElMessage.error('提交失败，请重试')
  } finally {
    submitting.value = false
  }
}

function resetForm() {
  formRef.value.resetFields()
  form.value = { workType: null, authors: '', className: '', introduction: '' }
  imageFile.value = null
  uploadRef.value?.clearFiles()
}
</script>

<style scoped>
.submit-page { min-height: 100vh; background: #FAFAF8; }
.page-header {
  background: linear-gradient(135deg, #9B2335 0%, #D4514E 100%);
  color: #fff; padding: 16px 24px; display: flex; align-items: center; gap: 16px;
  box-shadow: 0 2px 12px rgba(155,35,53,0.2);
}
.page-header .el-button { color: #fff; }
.page-header h2 { font-size: 1.2em; }
.form-container {
  max-width: 600px; margin: 32px auto; background: #fff; border-radius: 12px;
  padding: 32px; box-shadow: 0 2px 12px rgba(0,0,0,0.05);
}
.upload-tip { color: #94a3b8; font-size: 12px; margin-top: 4px; }
.success-content { text-align: center; padding: 20px 0; }
.success-content h3 { margin: 16px 0 8px; }
.success-content .work-code {
  font-size: 2em; font-weight: bold; color: #9B2335; letter-spacing: 2px;
  padding: 12px; background: #fdf2f2; border-radius: 8px; margin: 12px 0;
  font-family: 'Courier New', monospace;
}
.success-content .tip { color: #D97706; font-size: 14px; }
@media (max-width: 768px) {
  .page-header { padding: 12px 16px; gap: 10px; }
  .form-container { margin: 16px; padding: 20px 16px; }
  .form-container :deep(.el-form-item__label) { width: 80px !important; }
  .success-content .work-code { font-size: 1.5em; }
}
</style>
