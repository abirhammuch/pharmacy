import { useState } from 'react'
import AdminLayout from './layouts/AdminLayout'
import InventoryPage from './pages/InventoryPage'
import AddMedicinePage from './pages/AddMedicinePage'

function App() {
  const [activePage, setActivePage] = useState('Inventory')
  
  return (
    <AdminLayout activePage={activePage} onNavigate={setActivePage}>
      {activePage === 'Inventory' && <InventoryPage onNavigate={setActivePage} />}
      {activePage === 'Add Medicine' && <AddMedicinePage onNavigate={setActivePage} />}
      {!['Inventory', 'Add Medicine'].includes(activePage) && (
        <div className="rounded-xl border border-slate-200 bg-white p-8">
          <h1 className="text-2xl font-bold text-slate-900">{activePage}</h1>
          <p className="mt-2 text-sm text-slate-500">This section is ready for its next implementation.</p>
        </div>
      )}
    </AdminLayout>
  )
}

export default App
