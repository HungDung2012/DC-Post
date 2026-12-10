import axios from 'axios'
import { expireSession, TOKEN_KEY } from '../auth/session'

// When the app is opened from another PC on the LAN, use the same host IP for the API.
// On the GPS laptop, opening http://localhost:5173 keeps geolocation in a secure context.
const apiHost = window.location.hostname || '127.0.0.1'
const apiProtocol = window.location.protocol === 'https:' ? 'https:' : 'http:'
const defaultApiUrl = `${apiProtocol}//${apiHost}:8080/api/v1`

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || defaultApiUrl,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' }
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !String(error.config?.url || '').includes('/auth/login')) {
      expireSession()
    }
    return Promise.reject(error)
  }
)

export default api
