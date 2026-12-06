import axios from 'axios'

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
  const token = localStorage.getItem('shipment_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !String(error.config?.url || '').includes('/auth/login')) {
      localStorage.removeItem('shipment_token')
      localStorage.removeItem('shipment_user')
      if (window.location.pathname !== '/login') window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export default api
