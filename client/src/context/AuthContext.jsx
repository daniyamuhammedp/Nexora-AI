// Manages authentication state, user information, login, registration and logout.
import {
  useEffect,
  useState
} from 'react'

import api from '../services/api'
import AuthStateContext from './AuthStateContext'

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // Checks whether a saved token is still valid.
  useEffect(() => {
    const verifyUser = async () => {
      const token = localStorage.getItem('nexora_token')

      if (!token) {
        setLoading(false)
        return
      }

      try {
        const response = await api.get('/auth/me')
        setUser(response.data.user)
      } catch {
        localStorage.removeItem('nexora_token')
        setUser(null)
      } finally {
        setLoading(false)
      }
    }

    verifyUser()
  }, [])

  // Registers a new user.
  const register = async (userData) => {
    const response = await api.post('/auth/register', userData)

    localStorage.setItem('nexora_token', response.data.token)
    setUser(response.data.user)

    return response.data
  }

  // Authenticates an existing user.
  const login = async (credentials) => {
    const response = await api.post('/auth/login', credentials)

    localStorage.setItem('nexora_token', response.data.token)
    setUser(response.data.user)

    return response.data
  }

  // Clears the local authentication session.
  const logout = () => {
    localStorage.removeItem('nexora_token')
    setUser(null)
  }

  return (
    <AuthStateContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        register,
        login,
        logout
      }}
    >
      {children}
    </AuthStateContext.Provider>
  )
}