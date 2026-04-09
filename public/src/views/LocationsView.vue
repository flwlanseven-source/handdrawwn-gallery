<template>
  <div class="locations-view">
    <h1 class="view-title">Locations</h1>

    <div v-if="loading" class="loading-container">
      <div class="loading-spinner"></div>
      <p>Loading locations...</p>
    </div>

    <div v-else-if="locations.length === 0" class="no-data">
      <p>No locations in the gallery yet.</p>
    </div>

    <div v-else class="locations-list">
      <div
        v-for="location in locations"
        :key="location.name"
        class="location-card card-paper"
        @click="navigateToLocation(location.name)"
      >
        <div class="location-icon">📍</div>
        <div class="location-info">
          <h3 class="location-name">{{ location.name }}</h3>
          <p class="location-count">{{ location.count }} images</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const loading = ref(false)
const images = ref([])

const locations = computed(() => {
  const locationCounts = {}

  images.value.forEach(img => {
    if (img.location) {
      locationCounts[img.location] = (locationCounts[img.location] || 0) + 1
    }
  })

  return Object.entries(locationCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
})

const navigateToLocation = (locationName) => {
  router.push(`/filter/location/${encodeURIComponent(locationName)}`)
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
.locations-view {
  max-width: 800px;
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

.locations-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.location-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem;
  border-radius: 8px;
  cursor: pointer;
  transition: transform 0.2s ease;
}

.location-card:hover {
  transform: translateX(4px);
}

.location-icon {
  font-size: 2rem;
  flex-shrink: 0;
}

.location-info {
  flex: 1;
}

.location-name {
  font-family: 'Noto Serif SC', serif;
  font-size: 1.125rem;
  margin: 0 0 0.25rem 0;
  color: var(--ink-black);
}

.location-count {
  color: #888;
  font-size: 0.875rem;
  margin: 0;
}
</style>
