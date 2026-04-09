<template>
  <div class="works-view">
    <h1 class="view-title">Works</h1>

    <div v-if="loading" class="loading-container">
      <div class="loading-spinner"></div>
      <p>Loading works...</p>
    </div>

    <div v-else-if="works.length === 0" class="no-data">
      <p>No works in the gallery yet.</p>
    </div>

    <div v-else class="works-grid">
      <div
        v-for="work in works"
        :key="work.name"
        class="work-card card-paper"
        @click="navigateToWork(work.name)"
      >
        <div class="work-cover">
          <img v-if="work.coverUrl" :src="work.coverUrl" :alt="work.name" />
          <div v-else class="work-placeholder">{{ work.name.charAt(0).toUpperCase() }}</div>
        </div>
        <div class="work-info">
          <h3 class="work-name">{{ work.name }}</h3>
          <p class="work-count">{{ work.count }} images</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useGalleryStore } from '../stores/gallery.store'

const router = useRouter()
const galleryStore = useGalleryStore()

const loading = ref(false)
const images = ref([])

const works = computed(() => {
  const workCounts = {}
  const workCovers = {}

  images.value.forEach(img => {
    if (img.work) {
      workCounts[img.work] = (workCounts[img.work] || 0) + 1
      if (!workCovers[img.work] && img.url) {
        workCovers[img.work] = img.url
      }
    }
  })

  return Object.entries(workCounts)
    .map(([name, count]) => ({
      name,
      count,
      coverUrl: workCovers[name]
    }))
    .sort((a, b) => b.count - a.count)
})

const navigateToWork = (workName) => {
  router.push(`/filter/work/${encodeURIComponent(workName)}`)
}

const fetchAllImages = async () => {
  loading.value = true
  try {
    const response = await fetch('/api/images?limit=1000')
    const data = await response.json()
    // Add url property for template binding
    images.value = (data.images || []).map(img => ({
      ...img,
      url: img.thumb_path
    }))
  } catch (error) {
    console.error('Failed to fetch images:', error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchAllImages()
})
</script>

<style scoped>
.works-view {
  max-width: 1200px;
  margin: 0 auto;
  padding: 2rem;
}

.view-title {
  font-family: 'Noto Serif SC', serif;
  font-size: 2rem;
  margin-bottom: 2rem;
  text-align: center;
}

.loading-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 300px;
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

.no-data {
  text-align: center;
  padding: 4rem 2rem;
  color: #666;
  font-size: 1.125rem;
}

.works-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 1.5rem;
}

.work-card {
  overflow: hidden;
  border-radius: 8px;
  cursor: pointer;
  transition: transform 0.2s ease;
}

.work-card:hover {
  transform: translateY(-4px);
}

.work-cover {
  width: 100%;
  height: 200px;
  overflow: hidden;
  background: #f5f5f5;
}

.work-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.work-card:hover .work-cover img {
  transform: scale(1.1);
}

.work-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'Noto Serif SC', serif;
  font-size: 4rem;
  color: #ccc;
  background: #f9f9f9;
}

.work-info {
  padding: 1rem;
  background: white;
}

.work-name {
  font-family: 'Noto Serif SC', serif;
  font-size: 1.125rem;
  margin: 0 0 0.25rem 0;
  color: var(--ink-black);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.work-count {
  color: #888;
  font-size: 0.875rem;
}
</style>
