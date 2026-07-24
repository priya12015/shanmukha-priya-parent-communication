import { useQuery, useMutation } from '@tanstack/react-query';
import { authService } from '@/features/authentication/services/auth-service';
import { useAuthStore } from '@/features/authentication/store/auth-store';

export function useAuth() {
  const { setUser, clearUser } = useAuthStore();

  const sessionQuery = useQuery({
    queryKey: ['session'],
    queryFn: async () => {
      try {
        const data = await authService.getSession();
        if (data?.user) {
          setUser(data.user);
        }
        return data;
      } catch {
        clearUser();
        return null;
      }
    },
    staleTime: Infinity,
  });

  const loginMutation = useMutation({
    mutationFn: authService.login,
    onSuccess: (data) => {
      setUser(data.user);
      
      // Handle 2FA requirement
      if (data.user.twoFactorEnabled) {
        window.location.href = '/2fa-verify';
        return;
      }
      
      // Handle temporary password requirement
      if (data.user.mustChangePassword) {
        window.location.href = '/change-password';
        return;
      }
      
      // Gracefully handle role mismatch by updating selected role
      if (data.user.role !== useAuthStore.getState().selectedRole) {
        useAuthStore.getState().setSelectedRole(data.user.role);
      }
      
      window.location.href = '/dashboard';
    },
  });

  const logoutMutation = useMutation({
    mutationFn: authService.logout,
    onSuccess: () => {
      clearUser();
      window.location.href = '/login';
    },
  });

  return {
    user: sessionQuery.data?.user,
    isLoading: sessionQuery.isLoading,
    login: loginMutation.mutate,
    isLoggingIn: loginMutation.isPending,
    logout: logoutMutation.mutate,
    error: loginMutation.error,
    resetLoginError: loginMutation.reset,
  };
}
