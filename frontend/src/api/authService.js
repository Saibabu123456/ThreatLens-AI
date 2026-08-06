import axiosClient from "./axiosClient";

// POST /api/auth/login
// Backend returns: { access_token, token_type, username, role, permissions }
export async function login(username, password) {
  const response = await axiosClient.post("/api/auth/login", { username, password });
  return response.data;
}

// POST /api/auth/logout  (requires Authorization header, added by axiosClient)
export async function logout() {
  const response = await axiosClient.post("/api/auth/logout");
  return response.data;
}
