import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api',
})

export const getAccess = () => localStorage.getItem('devblog_access')
export const getRefresh = () => localStorage.getItem('devblog_refresh')
export const saveTokens = (access, refresh) => {
  localStorage.setItem('devblog_access', access)
  if (refresh) localStorage.setItem('devblog_refresh', refresh)
}
export const clearTokens = () => {
  localStorage.removeItem('devblog_access')
  localStorage.removeItem('devblog_refresh')
}

api.interceptors.request.use((config) => {
  const token = getAccess()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use((response) => response, async (error) => {
  const request = error.config
  if (error.response?.status === 401 && request && !request._retried && getRefresh() && !request.url?.includes('/accounts/token/refresh/')) {
    request._retried = true
    try {
      const { data } = await axios.post(`${api.defaults.baseURL}/accounts/token/refresh/`, { refresh: getRefresh() })
      saveTokens(data.access, data.refresh)
      request.headers.Authorization = `Bearer ${data.access}`
      return api(request)
    } catch (refreshError) {
      clearTokens()
      window.dispatchEvent(new Event('devblog:session-expired'))
      return Promise.reject(refreshError)
    }
  }
  return Promise.reject(error)
})

export default api
