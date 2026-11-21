import { createContext, useState } from 'react'

export const AppContext = createContext(null)

export function AppContextProvider({ children }) {
  const [userLogin, setUserLogin] = useState(true)
  const currency = "ETB"
  const language = "en"
  const values = {
    currency,
    language,
    userLogin,
    setUserLogin
  }

  return <AppContext.Provider value={values}>{children}</AppContext.Provider>
}
