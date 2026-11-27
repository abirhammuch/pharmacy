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
import SoldDrugsPage from "./pages/SoldDrugsPage";
import ExpiryTrackerPage from "./pages/ExpiryTrackerPage";
import ExpensesPage from "./pages/ExpensesPage";
import SettingsPage from "./pages/SettingsPage";
import { AppContext } from "./context/AppContext";

const routeLabels = {
  "/seller": "Dashboard",
  "/admin": "Dashboard",
  "/dashboard": "Dashboard",
  "/inventory": "Inventory",
  "/drugs": "Drugs",
  "/add-medicine": "Purchase",
  "/reports": "Reports",
  "/sell-medicine": "Sell Medicine",
  "/sold-drugs": "Sold Drugs",
  "/add-seller": "Seller Management",
  "/expiry-tracker": "Expiry Tracker",
  "/expenses": "Expenses",
  "/settings": "Settings",
};

const routePaths = {
  Dashboard: "/dashboard",
  Inventory: "/inventory",
  Drugs: "/drugs",
  Purchase: "/add-medicine",
  Reports: "/reports",
  "Sell Medicine": "/sell-medicine",
  "Sold Drugs": "/sold-drugs",
  "Seller Management": "/add-seller",
  "Expiry Tracker": "/expiry-tracker",
  Expenses: "/expenses",
  Settings: "/settings",
};

function AppRoutes() {
  const { userLogin, login, auth } = useContext(AppContext);
  const location = useLocation();
  const navigate = useNavigate();
  const activePage = routeLabels[location.pathname] || "";

  const navigateToPage = (page) => {
    if (page === "Dashboard") {
      navigate(
        auth.user?.role === "admin" ? "/admin" : "/seller",
      );
      return;
    }
    navigate(
      routePaths[page] ||
        (auth.user?.role === "admin" ? "/admin" : "/sell-medicine"),
    );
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
        <Route
          path="/seller"
          element={<AuthPage onLogin={login} role="seller" />}
        />
        <Route
          path="/admin"
          element={<AuthPage onLogin={login} role="admin" />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  const role = auth.user?.role;
  const normalizedPath = location.pathname.replace(/\/+$/, "") || "/";

  if (
    role === "seller" &&
    !["/sell-medicine", "/seller", "/sold-drugs"].includes(normalizedPath)
  ) {
    return <Navigate to="/sell-medicine" replace />;
  }

  if (
    role === "admin" &&
    ["/", "/login", "/seller", "/admin/login", "/dashboard"].includes(
      location.pathname,
    )
  ) {
    return <Navigate to="/admin" replace />;
  }

  if (location.pathname === "/login") {
    return <Navigate to="/admin" replace />;
  }

  return (
    <AdminLayout activePage={activePage} onNavigate={navigateToPage}>
      <Routes>
        <Route
          path="/"
          element={
            <Navigate
              to={role === "admin" ? "/admin" : "/sell-medicine"}
              replace
            />
          }
        />
        <Route
          path="/seller"
          element={<DashboardPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/admin"
          element={<DashboardPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/dashboard"
          element={
            <Navigate
              to={role === "admin" ? "/admin" : "/sell-medicine"}
              replace
            />
          }
        />
        <Route
          path="/inventory"
          element={<InventoryPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/drugs"
          element={
            <InventoryPage
              onNavigate={navigateToPage}
              title="Drugs"
              showOutOfStock
            />
          }
        />
        <Route
          path="/add-medicine"
          element={<AddMedicinePage />}
        />
        <Route
          path="/reports"
          element={<ReportsPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/sell-medicine"
          element={<SellMedicinePage onNavigate={navigateToPage} />}
        />
        <Route path="/sold-drugs" element={<SoldDrugsPage />} />
        <Route
          path="/expiry-tracker"
          element={<ExpiryTrackerPage onNavigate={navigateToPage} />}
        />
        <Route
          path="/expenses"
          element={<ExpensesPage />}
        />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/add-seller" element={<CustomersPage />} />
        <Route
          path="/customers"
          element={
            <Navigate to={role === "admin" ? "/admin" : "/seller"} replace />
          }
        />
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
