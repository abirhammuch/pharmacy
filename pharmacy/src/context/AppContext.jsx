import { createContext, useCallback, useEffect, useRef, useState } from "react";

export const AppContext = createContext(null);

function getTokenExpiration(token) {
  try {
    const encodedPayload = token.split(".")[1];
    const normalizedPayload = encodedPayload
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(encodedPayload.length / 4) * 4, "=");
    const payload = JSON.parse(atob(normalizedPayload));
    return Number.isFinite(payload.exp) ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

export function AppContextProvider({ children }) {
  const [authWarning, setAuthWarning] = useState("");
  const [toast, setToast] = useState(null);
  const toastSequence = useRef(0);
  const [auth, setAuth] = useState(() => {
    const savedUser = localStorage.getItem("pharmacyUser");
    let user = null;

    try {
      user = savedUser ? JSON.parse(savedUser) : null;
    } catch {
      localStorage.removeItem("pharmacyUser");
      localStorage.removeItem("sellertokn");
      localStorage.removeItem("admintokn");
    }

    const tokenKey = user?.role === "admin" ? "admintokn" : "sellertokn";
    const token = user ? localStorage.getItem(tokenKey) : null;

    if (!token || getTokenExpiration(token) <= Date.now()) {
      localStorage.removeItem("pharmacyUser");
      localStorage.removeItem("admintokn");
      localStorage.removeItem("sellertokn");
    }

    localStorage.removeItem("pharmacyToken");

    const validToken = token && getTokenExpiration(token) > Date.now();
    return { token: validToken ? token : null, user: validToken ? user : null };
  });
  const userLogin = Boolean(auth.token);

  const login = (data) => {
    const tokenKey = data.user.role === "admin" ? "admintokn" : "sellertokn";
    localStorage.setItem(tokenKey, data.token);
    localStorage.setItem("pharmacyUser", JSON.stringify(data.user));
    localStorage.removeItem("pharmacyToken");
    setAuth({ token: data.token, user: data.user });
    setAuthWarning(data.syncWarning || "");
  };

  const logout = () => {
    const tokenKey = auth.user?.role === "admin" ? "admintokn" : "sellertokn";
    localStorage.removeItem(tokenKey);
    localStorage.removeItem("pharmacyUser");
    localStorage.removeItem("pharmacyToken");
    setAuth({ token: null, user: null });
    setAuthWarning("");
  };

  const showToast = useCallback((type, message) => {
    if (!message) return;
    toastSequence.current += 1;
    setToast({ id: toastSequence.current, type, message });
  }, []);

  const dismissToast = useCallback((id) => {
    setToast((current) => (current?.id === id ? null : current));
  }, []);

  const syncImmediately = useCallback(async () => {
    if (!window.pharmacyDesktop?.isDesktop) return;
    try {
      await window.pharmacyDesktop.syncImmediately();
    } catch (error) {
      showToast("error", `Unable to start synchronization: ${error.message}`);
    }
  }, [showToast]);

  useEffect(() => {
    if (!window.pharmacyDesktop?.isDesktop) return undefined;
    const handleOnline = () => {
      void syncImmediately();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [syncImmediately]);

  useEffect(() => {
    if (!auth.token) return undefined;
    const expiresAt = getTokenExpiration(auth.token);
    const timeout = setTimeout(
      () => {
        localStorage.removeItem("admintokn");
        localStorage.removeItem("sellertokn");
        localStorage.removeItem("pharmacyUser");
        setAuth({ token: null, user: null });
      },
      Math.max(0, expiresAt - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [auth.token, setAuth]);

  const currency = "ETB";
  const language = "en";
  const values = {
    currency,
    language,
    userLogin,
    auth,
    authWarning,
    toast,
    login,
    logout,
    showToast,
    dismissToast,
    syncImmediately,
  };

  return <AppContext.Provider value={values}>{children}</AppContext.Provider>;
}
