import { defineStore } from 'pinia'
import axios from 'axios'

export const useGalleryStore = defineStore('gallery', {
  state: () => ({
    images: [],
    pagination: {
      page: 1,
      limit: 50,
      total: 0,
      totalPages: 0
    },
    loading: false,
    currentFilter: null
  }),

  getters: {
    pinnedImages: (state) => state.images.filter(img => img.is_pinned),
    hasImages: (state) => state.images.length > 0
  },

  actions: {
    async fetchImages(filters = {}, page = 1) {
      this.loading = true
      try {
        const params = new URLSearchParams()
        params.set('page', page)
        params.set('limit', this.pagination.limit)

        if (filters.type && filters.value) {
          params.set('type', filters.type)
          params.set('value', filters.value)
        }

        const response = await axios.get(`/api/images?${params}`)
        // Add url property to each image for template binding
        this.images = response.data.images.map(img => ({
          ...img,
          url: img.thumb_path
        }))
        this.pagination = response.data.pagination
        this.currentFilter = filters.type ? filters : null
      } catch (error) {
        console.error('Failed to fetch images:', error)
        this.images = []
      } finally {
        this.loading = false
      }
    },

    async fetchImageById(id) {
      const response = await axios.get(`/api/images/${id}`)
      return response.data
    },

    async pinImage(id, isPinned) {
      await axios.post(`/api/images/${id}/pin`, { isPinned })
      await this.fetchImages(this.currentFilter || {}, this.pagination.page)
    },

    async deleteImage(id) {
      await axios.delete(`/api/images/${id}`)
      this.images = this.images.filter(img => img.id !== id)
    }
  }
})
