import { create } from 'zustand'
import { api } from '../lib/api'

/**
 * Global auth store.
 *
 * Persists the auth payload in localStorage under the key "auth" with shape:
 *   { user, token, role }
 */
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem('auth')) || null
  } catch {
    return null
  }
})()

export const useAuth = create((set, get) => ({
  user: saved?.user || null,
  token: saved?.token || null,
  role: saved?.role || 'candidate',

  async login(email, password) {
    // lib/api returns the parsed JSON body, not { data }
    const data = await api.post('/auth/login', { email, password })
    const normalizedUser = { ...data.user, _id: data.user?._id || data.user?.id }
    const role = normalizedUser?.role || 'candidate'

    set({ user: normalizedUser, token: data.token, role })
    try {
      localStorage.setItem('auth', JSON.stringify({ user: normalizedUser, token: data.token, role }))
    } catch {
      // ignore storage failures (e.g. private mode)
    }
  },

  async register(name, email, password, role) {
    await api.post('/auth/register', { name, email, password, role })
  },

  logout() {
    try {
      localStorage.removeItem('auth')
    } catch {
      // ignore
    }
    set({ user: null, token: null, role: 'candidate' })
  },

  setRole(role) {
    set({ role })
  },

  setUser(user) {
    set({ user })
  },
}))
