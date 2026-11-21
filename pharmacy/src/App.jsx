import { useContext } from 'react'
import AdminLayout from './layouts/AdminLayout'
import AuthPage from './pages/AuthPage'
import { AppContext } from './context/AppContext'

function App() {

  const {userLogin, setUserLogin} = useContext(AppContext)
  
  return (
    <AdminLayout>
      {userLogin ? <AuthPage setUserLogin={setUserLogin} /> : <h1>Welcome to the Pharmacy Management System</h1>}
    </AdminLayout>
  )
}

export default App
