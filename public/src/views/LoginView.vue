<template>
  <div class="login-view">
    <div class="login-container card-paper">
      <h1 class="login-title">{{ isRegister ? 'Register' : 'Login' }}</h1>

      <form @submit.prevent="handleSubmit" class="login-form">
        <div class="form-group">
          <label for="username">Username</label>
          <input
            type="text"
            id="username"
            v-model="username"
            placeholder="Enter your username"
            required
            :disabled="loading"
          />
        </div>

        <div class="form-group">
          <label for="password">Password</label>
          <input
            type="password"
            id="password"
            v-model="password"
            placeholder="Enter your password"
            required
            :disabled="loading"
          />
        </div>

        <div v-if="isRegister" class="form-group">
          <label for="confirmPassword">Confirm Password</label>
          <input
            type="password"
            id="confirmPassword"
            v-model="confirmPassword"
            placeholder="Confirm your password"
            required
            :disabled="loading"
          />
        </div>

        <div v-if="error" class="error-message">{{ error }}</div>

        <div class="form-actions">
          <button type="submit" class="btn-primary" :disabled="loading">
            {{ loading ? 'Processing...' : (isRegister ? 'Register' : 'Login') }}
          </button>
        </div>
      </form>

      <div class="login-switch">
        <span v-if="!isRegister">
          Don't have an account?
          <button type="button" @click="toggleMode" class="switch-link">Register</button>
        </span>
        <span v-else>
          Already have an account?
          <button type="button" @click="toggleMode" class="switch-link">Login</button>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.store'

const router = useRouter()
const authStore = useAuthStore()

const isRegister = ref(false)
const username = ref('')
const password = ref('')
const confirmPassword = ref('')
const error = ref('')
const loading = ref(false)

const toggleMode = () => {
  isRegister.value = !isRegister.value
  error.value = ''
  confirmPassword.value = ''
}

const handleSubmit = async () => {
  error.value = ''

  if (isRegister.value && password.value !== confirmPassword.value) {
    error.value = 'Passwords do not match'
    return
  }

  if (password.value.length < 6) {
    error.value = 'Password must be at least 6 characters'
    return
  }

  loading.value = true

  try {
    if (isRegister.value) {
      await authStore.register(username.value, password.value)
    } else {
      await authStore.login(username.value, password.value)
    }
    router.push('/')
  } catch (err) {
    console.error('Auth error:', err)
    error.value = err.response?.data?.message || 'Authentication failed. Please try again.'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-view {
  min-height: calc(100vh - 80px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
}

.login-container {
  width: 100%;
  max-width: 400px;
  padding: 2.5rem;
  border-radius: 12px;
}

.login-title {
  font-family: 'Noto Serif SC', serif;
  font-size: 1.75rem;
  margin: 0 0 2rem 0;
  text-align: center;
  color: var(--ink-black);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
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

.error-message {
  background: #fee;
  color: #c00;
  padding: 0.75rem 1rem;
  border-radius: 6px;
  font-size: 0.875rem;
  border: 1px solid #fcc;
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

.login-switch {
  text-align: center;
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid #eee;
  color: #666;
  font-size: 0.875rem;
}

.switch-link {
  background: transparent;
  border: none;
  color: var(--ink-black);
  font-weight: 600;
  cursor: pointer;
  text-decoration: underline;
  font-size: 0.875rem;
}

.switch-link:hover {
  color: #666;
}
</style>
