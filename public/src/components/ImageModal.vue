<template>
  <div class="image-modal-overlay" @click.self="$emit('close')">
    <div class="image-modal">
      <button class="modal-close" @click="$emit('close')">&times;</button>

      <div class="modal-content">
        <div class="modal-image-container">
          <img :src="image.url" :alt="image.title" class="modal-image" />
          <div v-if="image.is_pinned" class="pinned-badge">Pinned</div>
        </div>

        <div class="modal-sidebar">
          <h2 class="image-title">{{ image.title || 'Untitled' }}</h2>

          <div class="image-meta">
            <div v-if="image.capture_date || image.created_at" class="meta-item">
              <span class="meta-label">Date</span>
              <span class="meta-value">{{ formatDate(image.capture_date || image.created_at) }}</span>
            </div>

            <div v-if="image.work" class="meta-item">
              <span class="meta-label">Work</span>
              <router-link
                :to="`/filter/work/${encodeURIComponent(image.work)}`"
                class="meta-link"
              >
                {{ image.work }}
                <span class="meta-count">({{ getCount('work', image.work) }})</span>
              </router-link>
            </div>

            <div v-if="image.character" class="meta-item">
              <span class="meta-label">Character</span>
              <router-link
                :to="`/filter/character/${encodeURIComponent(image.character)}`"
                class="meta-link"
              >
                {{ image.character }}
                <span class="meta-count">({{ getCount('character', image.character) }})</span>
              </router-link>
            </div>

            <div v-if="image.city" class="meta-item">
              <span class="meta-label">Location</span>
              <router-link
                :to="`/filter/location/${encodeURIComponent(image.city)}`"
                class="meta-link"
              >
                {{ image.city }}
                <span class="meta-count">({{ getCount('city', image.city) }})</span>
              </router-link>
            </div>
          </div>

          <div class="modal-actions" v-if="authStore.isAdmin">
            <button
              @click="handlePinToggle"
              :class="['btn-pin', { pinned: image.is_pinned }]"
            >
              {{ image.is_pinned ? 'Unpin' : 'Pin' }}
            </button>
            <button @click="handleDelete" class="btn-delete">Delete</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useAuthStore } from '../stores/auth.store'
import { useGalleryStore } from '../stores/gallery.store'

const props = defineProps({
  image: {
    type: Object,
    required: true
  }
})

const emit = defineEmits(['close', 'deleted'])

const authStore = useAuthStore()
const galleryStore = useGalleryStore()

// 缓存所有图片数据用于计算合集数量
const allImages = ref([])

// 加载所有图片数据
onMounted(async () => {
  try {
    const response = await fetch('/api/images?limit=1000')
    const data = await response.json()
    allImages.value = data.images || []
  } catch (error) {
    console.error('Failed to fetch images for count:', error)
  }
})

const getCount = (type, value) => {
  if (!value) return 0
  return allImages.value.filter(img => img[type] === value).length
}

const formatDate = (dateString) => {
  const date = new Date(dateString)
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
}

const handlePinToggle = async () => {
  try {
    await galleryStore.pinImage(props.image.id, !props.image.is_pinned)
    emit('close')
  } catch (error) {
    console.error('Failed to toggle pin:', error)
  }
}

const handleDelete = async () => {
  if (!confirm('Are you sure you want to delete this image?')) return

  try {
    await galleryStore.deleteImage(props.image.id)
    emit('deleted', props.image.id)
    emit('close')
  } catch (error) {
    console.error('Failed to delete image:', error)
  }
}
</script>

<style scoped>
.image-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
  overflow-y: auto;
}

.image-modal {
  background: white;
  border-radius: 12px;
  max-width: 1200px;
  width: 100%;
  max-height: 90vh;
  overflow: hidden;
  position: relative;
}

.modal-close {
  position: absolute;
  top: 1rem;
  right: 1rem;
  background: rgba(0, 0, 0, 0.5);
  color: white;
  border: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 1.5rem;
  cursor: pointer;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s ease;
}

.modal-close:hover {
  background: rgba(0, 0, 0, 0.8);
}

.modal-content {
  display: grid;
  grid-template-columns: 1fr 350px;
  max-height: 90vh;
}

.modal-image-container {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f5f5;
  padding: 2rem;
}

.modal-image {
  max-width: 100%;
  max-height: 85vh;
  object-fit: contain;
}

.pinned-badge {
  position: absolute;
  top: 1rem;
  left: 1rem;
  background: #ffd700;
  color: #333;
  padding: 0.4rem 0.8rem;
  border-radius: 4px;
  font-weight: 600;
  font-size: 0.875rem;
}

.modal-sidebar {
  padding: 2rem;
  overflow-y: auto;
  border-left: 1px solid #eee;
}

.image-title {
  font-family: 'Noto Serif SC', serif;
  font-size: 1.5rem;
  margin: 0 0 1.5rem 0;
  padding-bottom: 1rem;
  border-bottom: 1px solid #eee;
}

.image-meta {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.meta-item {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.meta-label {
  font-size: 0.75rem;
  text-transform: uppercase;
  color: #888;
  letter-spacing: 0.5px;
  font-weight: 600;
}

.meta-value {
  font-size: 1rem;
  color: var(--ink-black);
}

.meta-link {
  color: var(--ink-black);
  text-decoration: underline;
  font-weight: 500;
  transition: color 0.2s ease;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.meta-link:hover {
  color: #666;
}

.meta-count {
  color: #888;
  font-size: 0.875rem;
  font-weight: 400;
}

.tags-container {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.tag {
  background: #f0f0f0;
  padding: 0.3rem 0.6rem;
  border-radius: 4px;
  font-size: 0.875rem;
  color: #555;
}

.modal-actions {
  margin-top: 2rem;
  padding-top: 1.5rem;
  border-top: 1px solid #eee;
  display: flex;
  gap: 1rem;
}

.btn-pin, .btn-delete {
  padding: 0.6rem 1.2rem;
  border-radius: 6px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  border: 1px solid #ddd;
  background: white;
}

.btn-pin {
  border-color: var(--ink-black);
}

.btn-pin.pinned {
  background: #fff3cd;
  border-color: #ffc107;
}

.btn-pin:hover:not(.pinned) {
  background: var(--ink-black);
  color: white;
}

.btn-delete {
  border-color: #dc3545;
  color: #dc3545;
}

.btn-delete:hover {
  background: #dc3545;
  color: white;
}

@media (max-width: 900px) {
  .modal-content {
    grid-template-columns: 1fr;
    max-height: none;
    overflow-y: auto;
  }

  .modal-sidebar {
    border-left: none;
    border-top: 1px solid #eee;
  }

  .image-modal-overlay {
    padding: 1rem;
  }
}
</style>
