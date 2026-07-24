import { createFileRoute, redirect } from '@tanstack/react-router'
import { ChangePassword } from '@/features/authentication/components/change-password'
import { useAuthStore } from '@/features/authentication/store/auth-store'
import { authService } from '@/features/authentication/services/auth-service'

export const Route = createFileRoute('/change-password')({
  beforeLoad: async () => {
    let user = useAuthStore.getState().user

    if (!user) {
      try {
        const session = await authService.getSession()
        user = session?.user ?? null
        if (user) useAuthStore.getState().setUser(user)
      } catch {
        user = null
      }
    }

    if (!user) throw redirect({ to: '/login' })
    if (!user.mustChangePassword) throw redirect({ to: '/dashboard' })
  },
  component: ChangePasswordPage,
})

function ChangePasswordPage() {
  return <ChangePassword />
}
