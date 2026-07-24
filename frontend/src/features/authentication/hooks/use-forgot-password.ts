import { useMutation } from '@tanstack/react-query';
import { authService } from '@/features/authentication/services/auth-service';

export function useForgotPassword() {
  const mutation = useMutation({
    mutationFn: authService.forgetPassword,
  });

  return {
    forgotPassword: mutation.mutate,
    forgotPasswordAsync: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isSuccess: mutation.isSuccess,
    error: mutation.error,
  };
}
