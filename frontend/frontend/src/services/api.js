// frontend/.../services/api.js
import axios from "axios";

/**
 * Canonical API client:
 * - Always use relative base `/api`
 * - Let Vite proxy forward to backend (http://localhost:8080)
 * This prevents double `/api/api` and socket hang ups.
 */
const api = axios.create({
  baseURL: "/api",
  withCredentials: false,
});

export default api;
