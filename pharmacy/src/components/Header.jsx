import { Bell, ChevronDown, LogOut, Menu } from "lucide-react";
import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppContext } from "../context/AppContext";

const Header = ({ onMenuClick }) => {
  const { userLogin, auth, logout } = useContext(AppContext);
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);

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
