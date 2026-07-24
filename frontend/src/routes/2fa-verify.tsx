import { createFileRoute, redirect } from '@tanstack/react-router'
import { TwoFactorVerify } from '@/features/authentication/components/two-factor-verify'
import { useAuthStore } from '@/features/authentication/store/auth-store'
import { authService } from '@/features/authentication/services/auth-service'

export const Route = createFileRoute('/2fa-verify')({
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
    if (!user.twoFactorEnabled) throw redirect({ to: '/dashboard' })
  },
  component: TwoFactorPage,
})

function TwoFactorPage() {
  return <TwoFactorVerify />
}
