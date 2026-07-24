import { createFileRoute } from '@tanstack/react-router'
import { ResetPasswordForm } from '@/features/authentication/components/reset-password-form'
import { z } from 'zod'

export const Route = createFileRoute('/reset-password')({
  validateSearch: z.object({
    token: z.string().optional(),
  }),
  component: ResetPasswordPage,
})

function ResetPasswordPage() {
  const { token } = Route.useSearch()

  if (!token) {
    return (
      <div className="login-wrapper">
        <div className="login-container">
          <div className="login-card">
            <div className="login-card-content p-8 text-center">
              <h3>Invalid Reset Link</h3>
              <p className="mt-4">The password reset link is missing a token or is invalid.</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return <ResetPasswordForm token={token} />
}
