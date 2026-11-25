import { createContext, useState } from "react";

export const AppContext = createContext(null);

export function AppContextProvider({ children }) {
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

    if (!token) {
      localStorage.removeItem("pharmacyUser");
    }

    localStorage.removeItem("pharmacyToken");

    return { token: token || null, user: token ? user : null };
  });
  const userLogin = Boolean(auth.token);

  const login = (data) => {
    const tokenKey = data.user.role === "admin" ? "admintokn" : "sellertokn";
    localStorage.setItem(tokenKey, data.token);
    localStorage.setItem("pharmacyUser", JSON.stringify(data.user));
    localStorage.removeItem("pharmacyToken");
    setAuth({ token: data.token, user: data.user });
  };

  const logout = () => {
    const tokenKey = auth.user?.role === "admin" ? "admintokn" : "sellertokn";
    localStorage.removeItem(tokenKey);
    localStorage.removeItem("pharmacyUser");
    localStorage.removeItem("pharmacyToken");
    setAuth({ token: null, user: null });
  };

  const currency = "ETB";
  const language = "en";
  const values = {
    currency,
    language,
    userLogin,
    auth,
    login,
    logout,
  };

  return <AppContext.Provider value={values}>{children}</AppContext.Provider>;
}
