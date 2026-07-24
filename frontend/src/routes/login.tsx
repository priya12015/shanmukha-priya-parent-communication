import { createFileRoute, redirect } from '@tanstack/react-router'
import { LoginForm } from '@/features/authentication/components/login-form'
import { useAuthStore } from '@/features/authentication/store/auth-store'
import { authService } from '@/features/authentication/services/auth-service'
import { z } from 'zod'

export const Route = createFileRoute('/login')({
  // Allow ?error= query param (set by Better Auth errorCallbackURL on failed OAuth)
  validateSearch: z.object({
    error: z.string().optional(),
  }),
  beforeLoad: async () => {
    let user = useAuthStore.getState().user

    // Fallback: manually check localStorage in case Zustand hasn't hydrated yet
    if (!user) {
      try {
        const stored = localStorage.getItem('auth-storage')
        if (stored) {
          const parsed = JSON.parse(stored)
          if (parsed?.state?.user) {
            user = parsed.state.user
            useAuthStore.getState().setUser(user!)
          }
        }
      } catch (e) {
        console.error('Failed to parse auth-storage from localStorage', e)
      }
    }

    if (!user) {
      try {
        const session = await authService.getSession()
        user = session?.user ?? null
        if (user) {
          useAuthStore.getState().setUser(user)
          // Store session for post-OAuth redirect handling
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('_auth_session', JSON.stringify(session))
          }
        }
      } catch (error) {
        console.error('Failed to fetch session:', error)
        user = null
        // Clear session storage on error
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('_auth_session')
        }
      }
    }

    if (user) {
      if (user.twoFactorEnabled) throw redirect({ to: '/2fa-verify' })
      if (user.mustChangePassword) throw redirect({ to: '/change-password' })
      throw redirect({ to: '/dashboard' })
    }
  },
  component: LoginPage,
})

function LoginPage() {
  return <LoginForm />
}
