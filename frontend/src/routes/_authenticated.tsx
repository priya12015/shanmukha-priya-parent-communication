import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/features/authentication/store/auth-store'
import { authService } from '@/features/authentication/services/auth-service'

export const Route = createFileRoute('/_authenticated')({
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
        if (user) useAuthStore.getState().setUser(user)
      } catch {
        user = null
      }
    }

    if (!user) {
      throw redirect({
        to: '/login',
      })
    }
  },
  component: AuthenticatedLayout,
})

function AuthenticatedLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Outlet />
    </div>
  )
}
