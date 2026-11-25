import { createContext, useState } from "react";

export const AppContext = createContext(null);

export function AppContextProvider({ children }) {
  const [auth, setAuth] = useState(() => {
    const token = localStorage.getItem("pharmacyToken");
    const savedUser = localStorage.getItem("pharmacyUser");
    let user = null;

    try {
      user = savedUser ? JSON.parse(savedUser) : null;
    } catch {
      localStorage.removeItem("pharmacyToken");
      localStorage.removeItem("pharmacyUser");
    }

    return { token: user ? token : null, user };
  });
  const userLogin = Boolean(auth.token);

  const login = (data) => {
    localStorage.setItem("pharmacyToken", data.token);
    localStorage.setItem("pharmacyUser", JSON.stringify(data.user));
    setAuth({ token: data.token, user: data.user });
  };

  const logout = () => {
    localStorage.removeItem("pharmacyToken");
    localStorage.removeItem("pharmacyUser");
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
