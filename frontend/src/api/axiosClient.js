import axios from "axios";
import { getToken, clearAuth } from "../utils/tokenStorage";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

// Attach the stored JWT/bearer token to every outgoing request.
axiosClient.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// One place to react to auth failures: clear stale tokens and let the app
// redirect to /login. We don't hard-redirect here (avoids surprising
// navigation inside a data-fetch call) — ProtectedRoute handles that once
// isAuthenticated flips to false.
let onUnauthorized = () => {};
export function registerUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      clearAuth();
      onUnauthorized();
    }
    return Promise.reject(error);
  }
);

export default axiosClient;
export { API_BASE_URL };
