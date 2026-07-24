import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, Role } from '@/features/authentication/types/auth-types';

interface AuthState {
  user: User | null;
  selectedRole: Role | null;
  setUser: (user: User) => void;
  clearUser: () => void;
  setSelectedRole: (role: Role | null) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      selectedRole: null,
      setUser: (user) => set({ user }),
      clearUser: () => set({ user: null }),
      setSelectedRole: (selectedRole) => set({ selectedRole }),
    }),
    {
      name: 'auth-storage', // name of item in the storage (must be unique)
    }
  )
);
