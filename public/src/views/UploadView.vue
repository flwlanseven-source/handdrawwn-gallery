<template>
  <div class="upload-view">
    <div class="upload-container card-paper">
      <h1 class="upload-title">Upload Image</h1>

      <form @submit.prevent="handleUpload" class="upload-form">
        <div class="form-group">
          <label for="file">Select Image</label>
          <div
            class="file-dropzone"
            :class="{ dragging: isDragging, 'has-file': selectedFile }"
            @dragover.prevent="isDragging = true"
            @dragleave.prevent="isDragging = false"
            @drop.prevent="handleDrop"
          >
            <input
              type="file"
              id="file"
              ref="fileInput"
              accept="image/*"
              @change="handleFileSelect"
              class="file-input"
            />
            <div v-if="!selectedFile" class="dropzone-content">
              <span class="dropzone-icon">📁</span>
              <p>Drag and drop an image here, or click to select</p>
              <span class="dropzone-hint">Supports: JPG, PNG, GIF, WebP</span>
            </div>
            <div v-else class="dropzone-preview">
              <img :src="previewUrl" :alt="selectedFile.name" />
              <div class="preview-info">
                <span class="file-name">{{ selectedFile.name }}</span>
                <span class="file-size">{{ formatFileSize(selectedFile.size) }}</span>
              </div>
              <button type="button" @click="clearFile" class="clear-btn">&times;</button>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label for="title">Title (optional)</label>
          <input
            type="text"
            id="title"
            v-model="title"
            placeholder="Enter a title for this image"
            :disabled="loading"
          />
        </div>

        <div v-if="error" class="error-message">{{ error }}</div>
        <div v-if="success" class="success-message">{{ success }}</div>

        <div v-if="uploadProgress > 0 && uploadProgress < 100" class="progress-container">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: uploadProgress + '%' }"></div>
          </div>
          <span class="progress-text">{{ uploadProgress }}%</span>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn-primary" :disabled="!selectedFile || loading">
            {{ loading ? 'Uploading...' : 'Upload' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'

const router = useRouter()

const selectedFile = ref(null)
const previewUrl = ref(null)
const title = ref('')
const isDragging = ref(false)
const loading = ref(false)
const error = ref('')
const success = ref('')
const uploadProgress = ref(0)

const fileInput = ref(null)

const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
}

const handleDrop = (event) => {
  isDragging.value = false
  const file = event.dataTransfer.files[0]
  if (file && file.type.startsWith('image/')) {
    setFile(file)
  }
}

const handleFileSelect = (event) => {
  const file = event.target.files[0]
  if (file) {
    setFile(file)
  }
}

const setFile = (file) => {
  selectedFile.value = file
  previewUrl.value = URL.createObjectURL(file)
  error.value = ''
}

const clearFile = () => {
  selectedFile.value = null
  previewUrl.value = null
  if (fileInput.value) {
    fileInput.value.value = ''
  }
}

const handleUpload = async () => {
  if (!selectedFile.value) return

  loading.value = true
  error.value = ''
  success.value = ''
  uploadProgress.value = 0

  const formData = new FormData()
  formData.append('image', selectedFile.value)
  if (title.value) {
    formData.append('title', title.value)
  }

  try {
    const response = await axios.post('/api/images', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      },
      onUploadProgress: (progressEvent) => {
        uploadProgress.value = Math.round((progressEvent.loaded * 100) / progressEvent.total)
      }
    })

    success.value = 'Image uploaded successfully!'
    uploadProgress.value = 100

    setTimeout(() => {
      router.push('/')
    }, 1000)
  } catch (err) {
    console.error('Upload error:', err)
    error.value = err.response?.data?.message || 'Upload failed. Please try again.'
    uploadProgress.value = 0
  } finally {
    loading.value = false
  }
}

onUnmounted(() => {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
  }
})
</script>

<style scoped>
.upload-view {
  min-height: calc(100vh - 80px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
}

.upload-container {
  width: 100%;
  max-width: 500px;
  padding: 2.5rem;
  border-radius: 12px;
}

.upload-title {
  font-family: 'Noto Serif SC', serif;
  font-size: 1.75rem;
  margin: 0 0 2rem 0;
  text-align: center;
  color: var(--ink-black);
}

.upload-form {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-group label {
  font-size: 0.875rem;
  font-weight: 600;
  color: #555;
}

.form-group input {
  padding: 0.75rem 1rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 1rem;
  transition: border-color 0.2s ease;
}

.form-group input:focus {
  outline: none;
  border-color: var(--ink-black);
}

.form-group input:disabled {
  background: #f5f5f5;
  cursor: not-allowed;
}

.file-dropzone {
  position: relative;
  border: 2px dashed #ddd;
  border-radius: 8px;
  padding: 2rem;
  text-align: center;
  transition: all 0.2s ease;
  min-height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.file-dropzone.dragging {
  border-color: var(--ink-black);
  background: rgba(0, 0, 0, 0.02);
}

.file-dropzone.has-file {
  border-style: solid;
  border-color: #4caf50;
}

.file-input {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}

.dropzone-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.dropzone-icon {
  font-size: 3rem;
  margin-bottom: 0.5rem;
}

.dropzone-content p {
  margin: 0;
  color: #666;
  font-weight: 500;
}

.dropzone-hint {
  font-size: 0.75rem;
  color: #999;
}

.dropzone-preview {
  position: relative;
  width: 100%;
}

.dropzone-preview img {
  max-width: 100%;
  max-height: 200px;
  border-radius: 8px;
  object-fit: contain;
}

.preview-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-top: 0.75rem;
}

.file-name {
  font-weight: 500;
  color: var(--ink-black);
  word-break: break-all;
}

.file-size {
  font-size: 0.75rem;
  color: #888;
}

.clear-btn {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  background: rgba(0, 0, 0, 0.7);
  color: white;
  border: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  font-size: 1.25rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s ease;
}

.clear-btn:hover {
  background: rgba(0, 0, 0, 0.9);
}

.error-message {
  background: #fee;
  color: #c00;
  padding: 0.75rem 1rem;
  border-radius: 6px;
  font-size: 0.875rem;
  border: 1px solid #fcc;
}

.success-message {
  background: #efe;
  color: #060;
  padding: 0.75rem 1rem;
  border-radius: 6px;
  font-size: 0.875rem;
  border: 1px solid #cfc;
}

.progress-container {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.progress-bar {
  flex: 1;
  height: 8px;
  background: #f0f0f0;
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--ink-black);
  transition: width 0.3s ease;
}

.progress-text {
  font-size: 0.875rem;
  font-weight: 600;
  color: #666;
  min-width: 45px;
  text-align: right;
}

.form-actions {
  margin-top: 0.5rem;
}

.btn-primary {
  width: 100%;
  padding: 0.875rem;
  background: var(--ink-black);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 1rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-primary:hover:not(:disabled) {
  background: #333;
  transform: translateY(-1px);
}

.btn-primary:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}
</style>
