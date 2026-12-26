import axios from 'axios';

const TOKEN_STORAGE_KEY = 'buyer_finder_token';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const reqUrl = String(error.config?.url || '');
    const isAuthAttempt = reqUrl.includes('/auth/login') || reqUrl.includes('/auth/register');

    if (status === 401 && !isAuthAttempt) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    }

    const isTimeout = error.code === 'ECONNABORTED' || /timeout/i.test(error.message || '');
    const message =
      error.response?.data?.message ||
      (isTimeout
        ? 'Request timed out. The backend server may be waking up or unreachable — please try again in a few seconds.'
        : error.message || 'An unexpected network error occurred');

    const normalizedError = new Error(message);
    normalizedError.status = status;
    normalizedError.details = error.response?.data?.details;
    normalizedError.raw = error;

    return Promise.reject(normalizedError);
  }
);

export { TOKEN_STORAGE_KEY };
export default api;
