import { useContext } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import AdminLayout from "./layouts/AdminLayout";
import InventoryPage from "./pages/InventoryPage";
import AddMedicinePage from "./pages/AddMedicinePage";
import DashboardPage from "./pages/DashboardPage";
import ReportsPage from "./pages/ReportsPage";
import SellMedicinePage from "./pages/SellMedicinePage";
import CustomersPage from "./pages/CustomersPage";
import AuthPage from "./pages/AuthPage";
import { AppContext } from "./context/AppContext";

const routeLabels = {
  "/dashboard": "Dashboard",
  "/inventory": "Inventory",
  "/add-medicine": "Add Medicine",
  "/reports": "Reports",
  "/sell-medicine": "Sell Medicine",
  "/customers": "Customers",
};

const routePaths = {
  Dashboard: "/dashboard",
  Inventory: "/inventory",
  "Add Medicine": "/add-medicine",
  Reports: "/reports",
  "Sell Medicine": "/sell-medicine",
  Customers: "/customers",
};

function AppRoutes() {
  const { userLogin, login, auth } = useContext(AppContext);
  const location = useLocation();
  const navigate = useNavigate();
  const activePage = routeLabels[location.pathname] || "";

  const navigateToPage = (page) => {
    navigate(routePaths[page] || "/dashboard");
  };

  if (!userLogin) {
    return (
      <Routes>
        <Route path="/" element={<AuthPage onLogin={login} role="seller" />} />
        <Route
          path="/login"
          element={<AuthPage onLogin={login} role="seller" />}
        />
        <Route
          path="/admin/login"
          element={<AuthPage onLogin={login} role="admin" />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  const role = auth.user?.role;

  if (role === "seller" && location.pathname === "/admin/login") {
    return <Navigate to="/" replace />;
  }

  if (location.pathname === "/login") {
    return <Navigate to={role === "admin" ? "/admin/login" : "/"} replace />;
  }

  return (
    <AdminLayout activePage={activePage} onNavigate={navigateToPage}>
      <Routes>
        <Route
          path="/"
          element={<DashboardPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/admin/login"
          element={<DashboardPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/dashboard"
          element={<DashboardPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/inventory"
          element={<InventoryPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/add-medicine"
          element={<AddMedicinePage onNavigate={navigateToPage} />}
        />
        <Route
          path="/reports"
          element={<ReportsPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/sell-medicine"
          element={<SellMedicinePage onNavigate={navigateToPage} />}
        />
        <Route path="/customers" element={<CustomersPage />} />
        <Route
          path="*"
          element={
            <div className="rounded-xl border border-slate-200 bg-white p-8">
              <h1 className="text-2xl font-bold text-slate-900">
                Page not found
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                The requested page does not exist.
              </p>
            </div>
          }
        />
      </Routes>
    </AdminLayout>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
