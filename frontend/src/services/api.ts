import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // ⚠️ REQUIRED
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add interceptor for mustChangePassword handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 403) {
      const errorCode = error.response?.data?.code || error.response?.data?.error;
      if (errorCode === 'MUST_CHANGE_PASSWORD') {
        window.location.href = error.response?.data?.redirectTo || '/change-password';
      }
    }
    return Promise.reject(error);
  }
);
