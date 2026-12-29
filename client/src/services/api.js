// Configures Axios for communication with the Nexora AI backend.
import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
})

// Automatically attaches the saved JWT to API requests.
api.interceptors.request.use(
  config => {
    const token = localStorage.getItem('nexora_token')

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    return config
  },
  error => Promise.reject(error)
)

export default api
