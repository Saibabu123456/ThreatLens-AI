import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import * as authService from "../api/authService";
import { registerUnauthorizedHandler } from "../api/axiosClient";
import { clearAuth, getStoredUser, getToken, setAuth } from "../utils/tokenStorage";
import { extractErrorMessage } from "../utils/errorHandler";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [token, setToken] = useState(() => getToken());
  const [isLoading, setIsLoading] = useState(false);

  // If any API call gets a 401, force the session back to logged-out state.
  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null);
      setToken(null);
      toast.error("Your session has expired. Please log in again.");
    });
  }, []);

  const login = useCallback(async (username, password) => {
    setIsLoading(true);
    try {
      const data = await authService.login(username, password);
      const nextUser = {
        username: data.username,
        role: data.role,
        permissions: data.permissions,
      };
      setAuth({ token: data.access_token, user: nextUser });
      setToken(data.access_token);
      setUser(nextUser);
      toast.success(`Welcome back, ${data.username}.`);
      return { success: true };
    } catch (error) {
      const message = extractErrorMessage(error, "Login failed. Check your credentials.");
      toast.error(message);
      return { success: false, message };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      if (token) {
        await authService.logout();
      }
    } catch {
      // Even if the network call fails, we still clear the local session below.
    } finally {
      clearAuth();
      setUser(null);
      setToken(null);
      toast.success("Logged out.");
    }
  }, [token]);

  const hasPermission = useCallback(
    (action) => Boolean(user?.permissions?.includes(action)),
    [user]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isLoading,
      login,
      logout,
      hasPermission,
    }),
    [user, token, isLoading, login, logout, hasPermission]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
