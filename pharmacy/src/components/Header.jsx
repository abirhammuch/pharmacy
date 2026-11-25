import { Bell, LogOut, Menu } from "lucide-react";
import { useContext } from "react";
import { useNavigate } from "react-router-dom";
import { AppContext } from "../context/AppContext";

const Header = ({ onMenuClick }) => {
  const { userLogin, auth, logout } = useContext(AppContext);
  const navigate = useNavigate();

  const handleLogout = () => {
    const role = auth.user?.role;
    logout();
    navigate(role === "admin" ? "/admin/login" : "/login", { replace: true });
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
          <button
            type="button"
            aria-label="Notifications"
            className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100"
          >
            <Bell size={20} />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full border-2 border-white bg-green-500" />
          </button>
          <div className="grid h-9 w-9 place-items-center rounded-full bg-green-100 text-sm font-bold text-green-700">
            {auth.user?.name?.charAt(0)?.toUpperCase() ||
              (auth.user?.role === "admin" ? "A" : "S")}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut size={17} />
            <span className="hidden sm:inline">Logout</span>
          </button>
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
