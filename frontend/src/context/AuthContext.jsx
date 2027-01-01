import { createContext, useCallback, useContext, useEffect, useState } from "react";

const AuthContext = createContext(null);
const API_BASE = `${(import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "")}/api/v1`;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(
    () => localStorage.getItem("stockAuraToken")
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function verifySession() {
  if (!token) {
    if (!cancelled) {
      setUser(null);
      setLoading(false);
    }
    return;
  }

  const restoreCachedUser = () => {
    try {
      const cachedUser = localStorage.getItem("stockAuraUser");
      if (!cancelled) {
        setUser(cachedUser ? JSON.parse(cachedUser) : null);
      }
    } catch {
      if (!cancelled) setUser(null);
    }
  };

  try {
    const response = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (response.status === 401 || response.status === 403) {
      if (!cancelled) {
        localStorage.removeItem("stockAuraToken");
        localStorage.removeItem("stockAuraUser");
        setToken(null);
        setUser(null);
      }
      return;
    }

    if (!response.ok) {
      restoreCachedUser();
      return;
    }

    const data = await response.json();

    if (!cancelled) {
      setUser(data);
      localStorage.setItem("stockAuraUser", JSON.stringify(data));
    }
  } catch {
    restoreCachedUser();
  } finally {
    if (!cancelled) setLoading(false);
  }
    }

    verifySession();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const login = async (identifier, password) => {
    try {
      const value = identifier.trim();

      const normalized = value.toUpperCase().startsWith("SC-")
        ? value.toUpperCase()
        : value.toLowerCase();

      const response = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: normalized,
          password
        })
      });

      const data = await response.json();

      if (!response.ok) {
        return {
          success: false,
          message: data.detail || "Login failed."
        };
      }

      localStorage.setItem("stockAuraToken", data.access_token);
      localStorage.setItem("stockAuraUser", JSON.stringify(data.user));

      setToken(data.access_token);
      setUser(data.user);

      return { success: true, user: data.user };
    } catch {
      return {
        success: false,
        message: "Cannot connect to the backend. Check that the server is running."
      };
    }
  };

  const getBootstrapStatus = useCallback(async () => {
  try {
    const response = await fetch(`${API_BASE}/auth/bootstrap-status`);
    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        setupRequired: true,
        registrationPending: false,
        statusUnavailable: true,
        message: "Unable to check initial system setup."
      };
    }

    return {
      success: true,
      setupRequired: Boolean(data.setup_required),
      registrationPending: Boolean(data.registration_pending),
      statusUnavailable: false
    };
  } catch {
    return {
      success: false,
      setupRequired: true,
      registrationPending: false,
      statusUnavailable: true,
      message: "Unable to contact the server. Initial setup status could not be verified."
    };
  }
}, []);

  const bootstrapSuperAdmin = async (fullName, email) => {
    try {
      const response = await fetch(`${API_BASE}/auth/bootstrap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase()
        })
      });

      const data = await response.json();

      if (!response.ok) {
        return {
          success: false,
          message: data.detail || "Super Admin registration could not be started."
        };
      }

      return {
        success: true,
        message: data.message || "A verification email has been sent. Open the email to verify your address and create your password."
      };
    } catch {
      return {
        success: false,
        message: "Cannot connect to the backend. Please try again."
      };
    }
  };

  const logout = async () => {
    const activeToken = token || localStorage.getItem("stockAuraToken");
    try {
      if (activeToken) {
        const response = await fetch(`${API_BASE}/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${activeToken}` },
        });
        if (!response.ok) console.warn("Logout audit request was not accepted.");
      }
    } catch (error) {
      console.warn("Logout audit request failed:", error);
    } finally {
      localStorage.removeItem("stockAuraToken");
      localStorage.removeItem("stockAuraUser");
      setToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        logout,
        getBootstrapStatus,
        bootstrapSuperAdmin
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
