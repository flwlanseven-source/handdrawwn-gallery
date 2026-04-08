<template>
  <div class="gallery-view">
    <div v-if="loading" class="loading-container">
      <div class="loading-spinner"></div>
      <p>Loading images...</p>
    </div>

    <div v-else class="gallery-container">
      <div v-if="filteredImages.length > 0" class="masonry-container">
        <div
          v-for="image in filteredImages"
          :key="image.id"
          class="masonry-item card-paper"
        >
          <div class="image-wrapper" @click="openModal(image)">
            <img :src="image.url" :alt="image.title" loading="lazy" />
            <div v-if="image.is_pinned" class="pinned-tag">Pinned</div>
          </div>
          <div class="image-info">
            <span class="image-title">{{ image.title || 'Untitled' }}</span>
            <span class="image-date">{{ formatDate(image.created_at) }}</span>
          </div>
        </div>
      </div>

      <div v-else class="no-images">
        <p>No images found.</p>
        <router-link to="/" class="back-link">View all images</router-link>
      </div>
    </div>

    <ImageModal
      v-if="selectedImage"
      :image="selectedImage"
      @close="closeModal"
      @deleted="handleDeleted"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useGalleryStore } from '../stores/gallery.store'
import { storeToRefs } from 'pinia'
import ImageModal from '../components/ImageModal.vue'

const route = useRoute()
const galleryStore = useGalleryStore()
const { images, loading } = storeToRefs(galleryStore)

const selectedImage = ref(null)

const filteredImages = computed(() => {
  const filterType = route.params.type
  const filterValue = route.params.value

  if (!filterType || !filterValue) {
    return images.value
  }

  return images.value.filter(img => {
    if (filterType === 'work') {
      return img.work === filterValue
    } else if (filterType === 'character') {
      return img.character === filterValue
    } else if (filterType === 'location') {
      return img.location === filterValue
    } else if (filterType === 'year') {
      const imgYear = new Date(img.created_at).getFullYear().toString()
      return imgYear === filterValue
    } else if (filterType === 'month') {
      const imgDate = new Date(img.created_at)
      const imgYear = imgDate.getFullYear().toString()
      const imgMonth = (imgDate.getMonth() + 1).toString().padStart(2, '0')
      return imgYear === filterValue.split('-')[0] && imgMonth === filterValue.split('-')[1]
    }
    return true
  })
})

const formatDate = (dateString) => {
  if (!dateString) return ''
  const date = new Date(dateString)
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
}

const openModal = (image) => {
  selectedImage.value = image
}

const closeModal = () => {
  selectedImage.value = null
}

const handleDeleted = (imageId) => {
  const index = images.value.findIndex(img => img.id === imageId)
  if (index !== -1) {
    images.value.splice(index, 1)
  }
}

const fetchImages = () => {
  const filterType = route.params.type
  const filterValue = route.params.value

  if (filterType && filterValue) {
    galleryStore.fetchImages({ type: filterType, value: filterValue })
  } else {
    galleryStore.fetchImages()
  }
}

watch(() => route.fullPath, () => {
  fetchImages()
})

onMounted(() => {
  fetchImages()
})
</script>

<style scoped>
.gallery-view {
  min-height: calc(100vh - 80px);
  padding: 2rem;
}

.loading-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 400px;
  gap: 1rem;
}

.loading-spinner {
  width: 48px;
  height: 48px;
  border: 4px solid #f3f3f3;
  border-top: 4px solid var(--ink-black);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.gallery-container {
  max-width: 1400px;
  margin: 0 auto;
}

.masonry-container {
  column-count: 2;
  column-gap: 1.5rem;
}

@media (min-width: 768px) {
  .masonry-container {
    column-count: 3;
  }
}

@media (min-width: 1024px) {
  .masonry-container {
    column-count: 4;
  }
}

.masonry-item {
  break-inside: avoid;
  margin-bottom: 1.5rem;
  overflow: hidden;
  border-radius: 8px;
}

.image-wrapper {
  position: relative;
  cursor: pointer;
  overflow: hidden;
}

.image-wrapper img {
  width: 100%;
  height: auto;
  display: block;
  transition: transform 0.3s ease;
}

.image-wrapper:hover img {
  transform: scale(1.05);
}

.pinned-tag {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  background: #ffd700;
  color: #333;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.image-info {
  padding: 0.75rem;
  background: white;
}

.image-title {
  display: block;
  font-weight: 500;
  margin-bottom: 0.25rem;
  color: var(--ink-black);
}

.image-date {
  font-size: 0.75rem;
  color: #888;
}

.no-images {
  text-align: center;
  padding: 4rem 2rem;
  color: #666;
}

.no-images p {
  margin-bottom: 1rem;
  font-size: 1.125rem;
}

.back-link {
  color: var(--ink-black);
  text-decoration: underline;
  font-weight: 500;
}

.back-link:hover {
  color: #666;
}
</style>
