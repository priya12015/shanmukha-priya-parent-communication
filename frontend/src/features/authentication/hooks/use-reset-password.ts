import { useMutation } from '@tanstack/react-query';
import { authService } from '@/features/authentication/services/auth-service';

export function useResetPassword() {
  const mutation = useMutation({
    mutationFn: authService.resetPassword,
  });

  return {
    resetPassword: mutation.mutate,
    resetPasswordAsync: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isSuccess: mutation.isSuccess,
    error: mutation.error,
  };
}
