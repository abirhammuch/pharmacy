import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  PackagePlus,
  ReceiptText,
  Settings,
  ShoppingCart,
  Users,
  CalendarClock,
  WalletCards,
  Pill,
} from "lucide-react";
import { useContext } from "react";
import { AppContext } from "../context/AppContext";

const navigation = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Inventory", icon: Boxes },
  { label: "Drugs", icon: Pill },
  { label: "Purchase", icon: PackagePlus },
  { label: "Sell Medicine", icon: ShoppingCart },
  { label: "Sold Drugs", icon: ReceiptText },
  { label: "Expiry Tracker", icon: CalendarClock },
  { label: "Expenses", icon: WalletCards },
  { label: "Seller Management", icon: Users },
  { label: "Reports", icon: BarChart3 },
];

const Sidebar = ({ isOpen, onClose, activePage, onNavigate }) => {
  const { auth } = useContext(AppContext);
  const visibleNavigation =
    auth.user?.role === "seller"
      ? navigation.filter(({ label }) =>
          ["Dashboard", "Sell Medicine", "Sold Drugs"].includes(label),
        )
      : navigation;

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed bottom-0 left-0 top-16 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-300 lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleNavigation.map(({ label, icon: Icon }) => (
            <button
              type="button"
              key={label}
              onClick={() => {
                onNavigate(label);
                onClose();
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                activePage === label
                  ? "bg-green-50 text-green-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon size={19} strokeWidth={2} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {auth.user?.role === "admin" && (
          <div className="border-t border-slate-200 p-3">
            <button
              type="button"
              onClick={() => {
                onNavigate("Settings");
                onClose();
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                activePage === "Settings"
                  ? "bg-green-50 text-green-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Settings size={19} />
              <span>Settings</span>
            </button>
          </div>
        )}
      </aside>
    </>
  );
};

export default Sidebar;
