import { createRouter, createWebHistory } from 'vue-router'
import GalleryView from '../views/GalleryView.vue'
import TimelineView from '../views/TimelineView.vue'
import WorksView from '../views/WorksView.vue'
import LocationsView from '../views/LocationsView.vue'
import LoginView from '../views/LoginView.vue'
import UploadView from '../views/UploadView.vue'

const routes = [
  { path: '/', name: 'Gallery', component: GalleryView },
  { path: '/timeline', name: 'Timeline', component: TimelineView },
  { path: '/timeline/:year', name: 'TimelineYear', component: TimelineView },
  { path: '/timeline/:year/:month', name: 'TimelineMonth', component: GalleryView },
  { path: '/works', name: 'Works', component: WorksView },
  { path: '/locations', name: 'Locations', component: LocationsView },
  { path: '/filter/:type/:value', name: 'Filter', component: GalleryView },
  { path: '/login', name: 'Login', component: LoginView },
  { path: '/upload', name: 'Upload', component: UploadView, meta: { requiresAuth: true } }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('token')
  if (to.meta.requiresAuth && !token) {
    next('/login')
  } else {
    next()
  }
})

export default router
