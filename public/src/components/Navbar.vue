<template>
  <nav class="navbar">
    <div class="navbar-container">
      <div class="navbar-logo">
        <router-link to="/">
          <span class="logo-icon">🎨</span>
          <span class="logo-text">BlueCat's HandDrawn Gallery</span>
        </router-link>
      </div>

      <div class="navbar-links">
        <router-link to="/timeline" class="nav-link">Timeline</router-link>
        <router-link to="/works" class="nav-link">Works</router-link>
        <router-link to="/locations" class="nav-link">Locations</router-link>
      </div>

      <div class="navbar-actions">
        <template v-if="authStore.isAuthenticated">
          <router-link to="/upload" class="btn-upload">
            <span class="icon">+</span> Upload
          </router-link>
          <div class="user-info">
            <span class="username">{{ authStore.user?.username }}</span>
            <button @click="handleLogout" class="btn-logout">Logout</button>
          </div>
        </template>
        <template v-else>
          <router-link to="/login" class="btn-login">Login</router-link>
        </template>
      </div>
    </div>
  </nav>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.store'

const router = useRouter()
const authStore = useAuthStore()

const handleLogout = () => {
  authStore.logout()
  router.push('/')
}
</script>

<style scoped>
.navbar {
  background: white;
  border-bottom: 1px solid rgba(0, 0, 0, 0.1);
  padding: 1rem 0;
  position: sticky;
  top: 0;
  z-index: 100;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.05);
}

.navbar-container {
  max-width: 1400px;
  margin: 0 auto;
  padding: 0 2rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.navbar-logo a {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  text-decoration: none;
  color: var(--ink-black);
}

.logo-icon {
  font-size: 1.75rem;
}

.logo-text {
  font-family: 'Noto Serif SC', serif;
  font-size: 1.25rem;
  font-weight: 700;
}

.navbar-links {
  display: flex;
  gap: 2rem;
}

.nav-link {
  text-decoration: none;
  color: var(--ink-black);
  font-weight: 500;
  transition: color 0.2s ease;
  position: relative;
}

.nav-link:hover {
  color: #666;
}

.nav-link.router-link-active::after {
  content: '';
  position: absolute;
  bottom: -4px;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--ink-black);
}

.navbar-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.btn-upload {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  background: var(--ink-black);
  color: white;
  padding: 0.5rem 1rem;
  border-radius: 6px;
  text-decoration: none;
  font-weight: 500;
  transition: all 0.2s ease;
}

.btn-upload:hover {
  background: #333;
  transform: translateY(-1px);
}

.btn-upload .icon {
  font-size: 1.1rem;
  font-weight: bold;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.username {
  font-weight: 500;
  color: #666;
}

.btn-logout {
  background: transparent;
  border: 1px solid #ddd;
  padding: 0.4rem 0.8rem;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.2s ease;
}

.btn-logout:hover {
  border-color: #999;
  background: #f5f5f5;
}

.btn-login {
  background: transparent;
  border: 1px solid var(--ink-black);
  padding: 0.5rem 1rem;
  border-radius: 6px;
  text-decoration: none;
  color: var(--ink-black);
  font-weight: 500;
  transition: all 0.2s ease;
}

.btn-login:hover {
  background: var(--ink-black);
  color: white;
}

@media (max-width: 768px) {
  .navbar-container {
    flex-direction: column;
    gap: 1rem;
    padding: 1rem;
  }

  .navbar-links {
    gap: 1rem;
  }

  .navbar-actions {
    width: 100%;
    justify-content: center;
  }
}
</style>
