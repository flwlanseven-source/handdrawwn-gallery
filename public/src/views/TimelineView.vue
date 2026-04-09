<template>
  <div class="timeline-view">
    <h1 class="view-title">Timeline</h1>

    <div v-if="loading" class="loading-container">
      <div class="loading-spinner"></div>
      <p>Loading timeline...</p>
    </div>

    <div v-else-if="years.length === 0" class="no-data">
      <p>No images in the gallery yet.</p>
    </div>

    <div v-else-if="!year" class="years-list">
      <div
        v-for="yearData in years"
        :key="yearData.year"
        class="year-card card-paper"
        @click="navigateToYear(yearData.year)"
      >
        <h2 class="year-title">{{ yearData.year }}</h2>
        <p class="year-count">{{ yearData.count }} images</p>
      </div>
    </div>

    <div v-else-if="!month" class="months-list">
      <button @click="backToYears" class="btn-back">&larr; Back to Years</button>
      <h2 class="months-title">{{ year }}</h2>
      <div class="months-grid">
        <div
          v-for="monthData in months"
          :key="monthData.month"
          class="month-card card-paper"
          @click="navigateToMonth(monthData.month)"
        >
          <h3 class="month-name">{{ monthData.name }}</h3>
          <p class="month-count">{{ monthData.count }} images</p>
        </div>
      </div>
    </div>

    <div v-else class="month-view">
      <button @click="backToMonths" class="btn-back">&larr; Back to Months</button>
      <h2 class="month-title">{{ year }} - {{ monthName }}</h2>
      <router-link :to="galleryPath" class="view-gallery-link">
        View {{ monthName }} {{ year }} Gallery &rarr;
      </router-link>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useGalleryStore } from '../stores/gallery.store'

const route = useRoute()
const router = useRouter()
const galleryStore = useGalleryStore()

const loading = ref(false)
const images = ref([])

const year = computed(() => route.params.year)
const month = computed(() => route.params.month)

const monthName = computed(() => {
  if (!month.value) return ''
  const monthNum = parseInt(month.value, 10)
  const date = new Date(2000, monthNum - 1)
  return date.toLocaleDateString('en-US', { month: 'long' })
})

const galleryPath = computed(() => {
  if (!year.value || !month.value) return '/'
  return `/filter/month/${year.value}-${month.value}`
})

const years = computed(() => {
  const yearCounts = {}
  images.value.forEach(img => {
    // Use capture_date if available, fallback to created_at
    const dateStr = img.capture_date || img.created_at
    const imgYear = new Date(dateStr).getFullYear().toString()
    yearCounts[imgYear] = (yearCounts[imgYear] || 0) + 1
  })

  return Object.entries(yearCounts)
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => b.year - a.year)
})

const months = computed(() => {
  if (!year.value) return []

  const monthCounts = {}
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]

  images.value.forEach(img => {
    // Use capture_date if available, fallback to created_at
    const dateStr = img.capture_date || img.created_at
    const imgDate = new Date(dateStr)
    if (imgDate.getFullYear().toString() === year.value) {
      const monthNum = (imgDate.getMonth() + 1).toString().padStart(2, '0')
      monthCounts[monthNum] = (monthCounts[monthNum] || 0) + 1
    }
  })

  return Object.entries(monthCounts)
    .map(([monthNum, count]) => ({
      month: monthNum,
      name: monthNames[parseInt(monthNum, 10) - 1],
      count
    }))
    .sort((a, b) => a.month - b.month)
})

const navigateToYear = (yearValue) => {
  router.push(`/timeline/${yearValue}`)
}

const navigateToMonth = (monthValue) => {
  router.push(`/timeline/${year.value}/${monthValue}`)
}

const backToYears = () => {
  router.push('/timeline')
}

const backToMonths = () => {
  router.push(`/timeline/${year.value}`)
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

watch(() => route.fullPath, () => {
  fetchAllImages()
}, { immediate: true })

onMounted(() => {
  fetchAllImages()
})
</script>

<style scoped>
.timeline-view {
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

.years-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 1.5rem;
}

.year-card {
  padding: 2rem;
  text-align: center;
  cursor: pointer;
  transition: transform 0.2s ease;
}

.year-card:hover {
  transform: translateY(-4px);
}

.year-title {
  font-family: 'Noto Serif SC', serif;
  font-size: 2.5rem;
  margin: 0 0 0.5rem 0;
  color: var(--ink-black);
}

.year-count {
  color: #888;
  font-size: 0.875rem;
}

.months-list {
  max-width: 800px;
  margin: 0 auto;
}

.btn-back {
  background: transparent;
  border: none;
  padding: 0.5rem 0;
  margin-bottom: 1.5rem;
  cursor: pointer;
  color: #666;
  font-size: 1rem;
  transition: color 0.2s ease;
}

.btn-back:hover {
  color: var(--ink-black);
}

.months-title {
  font-family: 'Noto Serif SC', serif;
  font-size: 2rem;
  margin-bottom: 1.5rem;
  text-align: center;
}

.months-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 1rem;
}

.month-card {
  padding: 1.5rem;
  text-align: center;
  cursor: pointer;
  transition: transform 0.2s ease;
}

.month-card:hover {
  transform: translateY(-2px);
}

.month-name {
  font-family: 'Noto Serif SC', serif;
  font-size: 1.25rem;
  margin: 0 0 0.5rem 0;
  color: var(--ink-black);
}

.month-count {
  color: #888;
  font-size: 0.875rem;
}

.month-view {
  text-align: center;
  padding: 4rem 2rem;
}

.month-title {
  font-family: 'Noto Serif SC', serif;
  font-size: 2rem;
  margin-bottom: 1rem;
}

.view-gallery-link {
  display: inline-block;
  margin-top: 1rem;
  color: var(--ink-black);
  text-decoration: underline;
  font-weight: 500;
  transition: color 0.2s ease;
}

.view-gallery-link:hover {
  color: #666;
}
</style>
