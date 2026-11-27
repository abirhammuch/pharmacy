import { Bell, ChevronDown, LogOut, Menu } from "lucide-react";
import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppContext } from "../context/AppContext";
import { apiUrl } from "../lib/api";

function getStockAlertId(medicine) {
  const medicineId = medicine._id || medicine.id;
  return `${medicineId}:${medicine.status}:${medicine.quantity}`;
}

function readSeenStockAlerts(storageKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(saved)
      ? saved.filter((alertId) => typeof alertId === "string")
      : [];
  } catch (error) {
    console.error("Unable to read seen stock notifications:", error);
    return [];
  }
}

const Header = ({ onMenuClick }) => {
  const { userLogin, auth, logout } = useContext(AppContext);
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [stockAlerts, setStockAlerts] = useState([]);
  const seenAlertsStorageKey = `pharmacySeenStockAlerts:${auth.user?.id || auth.user?.email || "account"}`;
  const [seenAlertsState, setSeenAlertsState] = useState(() => ({
    storageKey: seenAlertsStorageKey,
    ids: readSeenStockAlerts(seenAlertsStorageKey),
  }));
  const seenAlertIds = new Set(
    seenAlertsState.storageKey === seenAlertsStorageKey
      ? seenAlertsState.ids
      : readSeenStockAlerts(seenAlertsStorageKey),
  );
  const unreadAlertCount = stockAlerts.filter(
    (medicine) => !seenAlertIds.has(getStockAlertId(medicine)),
  ).length;

  useEffect(() => {
    if (!userLogin) {
      setStockAlerts([]);
      return undefined;
    }

    const loadStockAlerts = async () => {
      try {
        const tokenKey =
          auth.user?.role === "admin" ? "admintokn" : "sellertokn";
        const token = localStorage.getItem(tokenKey);
        const response = await fetch(apiUrl("/medicines"), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const medicines = await response.json();

        if (response.ok && Array.isArray(medicines)) {
          setStockAlerts(
            medicines.filter((medicine) =>
              ["Low Stock", "Out of Stock"].includes(medicine.status),
            ),
          );
        }
      } catch {
        setStockAlerts([]);
      }
    };

    loadStockAlerts();
    const intervalId = window.setInterval(loadStockAlerts, 60000);
    return () => window.clearInterval(intervalId);
  }, [userLogin, auth.user?.role]);

  const handleLogout = () => {
    const role = auth.user?.role;
    logout();
    navigate(role === "admin" ? "/admin/login" : "/login", { replace: true });
  };

  const markStockAlertSeen = (medicine) => {
    const alertId = getStockAlertId(medicine);
    if (seenAlertIds.has(alertId)) return;

    const ids = [...seenAlertIds, alertId];
    try {
      localStorage.setItem(seenAlertsStorageKey, JSON.stringify(ids));
    } catch (error) {
      console.error("Unable to save seen stock notification:", error);
    }
    setSeenAlertsState({ storageKey: seenAlertsStorageKey, ids });
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() =>
            navigate(auth.user?.role === "admin" ? "/admin" : "/seller")
          }
          className="flex items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-green-600"
          aria-label="Go to home"
        >
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-green-600 text-lg font-bold text-white">
            W
          </div>
          <span className="text-xl font-bold text-slate-800">Wereb</span>
        </button>
      </div>

      {userLogin ? (
        <div className="flex items-center gap-3">
          <div
            className="relative"
            onMouseEnter={() => setNotificationsOpen(true)}
            onMouseLeave={() => setNotificationsOpen(false)}
          >
            <button
              type="button"
              onClick={() => setNotificationsOpen((current) => !current)}
              aria-expanded={notificationsOpen}
              aria-label={`Stock notifications, ${unreadAlertCount} unread`}
              className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100"
            >
              <Bell size={20} />
              {unreadAlertCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid min-h-5 min-w-5 place-items-center rounded-full border-2 border-white bg-red-500 px-1 text-[10px] font-bold text-white">
                  {unreadAlertCount > 99 ? "99+" : unreadAlertCount}
                </span>
              )}
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 top-full mt-1 w-[320px] rounded-lg border border-slate-200 bg-white shadow-lg">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <h2 className="text-sm font-bold text-slate-900">
                    Stock notifications
                  </h2>
                  <span className="text-xs text-slate-500">
                    {unreadAlertCount} unread / {stockAlerts.length} alerts
                  </span>
                </div>
                <div className="max-h-80 overflow-y-auto p-2">
                  {stockAlerts.length > 0 ? (
                    stockAlerts.slice(0, 8).map((medicine) => {
                      const seen = seenAlertIds.has(
                        getStockAlertId(medicine),
                      );
                      return (
                        <button
                          type="button"
                          key={medicine._id || medicine.id}
                          onClick={() => {
                            markStockAlertSeen(medicine);
                            setNotificationsOpen(false);
                            navigate("/inventory");
                          }}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-left hover:bg-slate-50 ${seen ? "bg-slate-50" : ""}`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {medicine.name}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {medicine.quantity} {medicine.unit} remaining
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            {seen && (
                              <span className="mb-1 block text-[10px] font-medium text-slate-400">
                                Seen
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2 py-1 text-[10px] font-bold ${medicine.status === "Out of Stock" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}
                            >
                              {medicine.status}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  ) : (
                    <p className="px-3 py-8 text-center text-sm text-slate-500">
                      No low-stock alerts.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
          <div
            className="relative"
            onMouseEnter={() => setProfileOpen(true)}
            onMouseLeave={() => setProfileOpen(false)}
          >
            <button
              type="button"
              onClick={() => setProfileOpen((current) => !current)}
              aria-expanded={profileOpen}
              className="flex h-10 items-center gap-2 rounded-lg px-1.5 text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-green-500"
              aria-label="Open profile menu"
            >
              <div className="grid h-9 w-9 place-items-center rounded-full bg-green-100 text-sm font-bold text-green-700">
                {auth.user?.name?.charAt(0)?.toUpperCase() ||
                  (auth.user?.role === "admin" ? "A" : "S")}
              </div>
              <ChevronDown
                size={16}
                className={`hidden transition-transform sm:block ${profileOpen ? "rotate-180" : ""}`}
              />
            </button>

            {profileOpen && (
              <div className="absolute right-0 top-full mt-1 w-56 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
                <div className="border-b border-slate-100 px-3 py-2">
                  <p className="truncate text-sm font-bold text-slate-800">
                    {auth.user?.name || "Pharmacy Staff"}
                  </p>
                  <p className="mt-0.5 text-xs capitalize text-slate-500">
                    {auth.user?.role || "Staff"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  <LogOut size={17} />
                  Logout
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Open sidebar"
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            onClick={onMenuClick}
          >
            <Menu size={22} />
          </button>
        </div>
      ) : (
        <div>
          <button className="text-white bg-green-600 px-3 py-2 rounded-2xl">
            Sign in
          </button>
        </div>
      )}
    </header>
  );
};

export default Header;
