import api from "../services/api";

export async function register({ name, email, password, role }) {
  return api.post("/auth/register", { name, email, password, role });
}

export async function login({ email, password }) {
  return api.post("/auth/login", { email, password });
}\n