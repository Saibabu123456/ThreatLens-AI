// Centralized localStorage access for the auth session. Kept in one file so
// the storage mechanism (localStorage today) can be swapped later — e.g. for
// an httpOnly-cookie + refresh-token scheme — without touching call sites.

const TOKEN_KEY = "taa_access_token";
const USER_KEY = "taa_user";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser() {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setAuth({ token, user }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
