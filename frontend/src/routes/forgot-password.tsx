import { createFileRoute } from '@tanstack/react-router'
import { ForgotPasswordForm } from '@/features/authentication/components/forgot-password-form'

export const Route = createFileRoute('/forgot-password')({
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  return <ForgotPasswordForm />
}
