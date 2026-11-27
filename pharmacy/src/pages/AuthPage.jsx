import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, Pill, ShieldCheck } from "lucide-react";
import { apiUrl } from "../lib/api";

const AuthPage = ({ onLogin, role = "seller" }) => {
  const navigate = useNavigate();
  const credentialKey = `pharmacyRemembered${role === "admin" ? "Admin" : "Seller"}`;
  const [rememberedCredentials] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(credentialKey) || "null");
      if (saved && typeof saved === "object") {
        localStorage.setItem(
          credentialKey,
          JSON.stringify({ email: saved.email || "" }),
        );
        return { email: saved.email || "" };
      }
    } catch {
      localStorage.removeItem(credentialKey);
    }
    return null;
  });
  const [email, setEmail] = useState(rememberedCredentials?.email || "");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(Boolean(rememberedCredentials));
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [cloudApiUrl, setCloudApiUrl] = useState(
    import.meta.env.VITE_CLOUD_API_URL ||
      "https://pharmacyapp-jet.vercel.app/api",
  );
  const isDesktop = Boolean(window.pharmacyDesktop?.isDesktop);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }

    setLoading(true);
    try {
      const endpoint = role === "admin" ? "admin" : "login";
      const response = await fetch(
        apiUrl(`/users/${endpoint}`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        },
      );
      const data = await response.json();

      if (!response.ok) {
        const message = data.message || "Unable to sign in.";
        if (isDesktop && response.status === 401) {
          throw new Error(
            `${message}. If this is your first sign-in on this desktop, use "Sign in online / renew offline access" while connected to the internet.`,
          );
        }
        throw new Error(message);
      }

      if (!data.user || data.user.role !== role) {
        throw new Error(
          role === "admin"
            ? "This account does not have admin access."
            : "This account is not registered as a seller.",
        );
      }

      if (rememberMe) {
        try {
          localStorage.setItem(
            credentialKey,
            JSON.stringify({ email: email.trim() }),
          );
        } catch {
          setError("Signed in, but the email preference could not be saved.");
        }
      } else {
        localStorage.removeItem(credentialKey);
      }

      onLogin(data);
      navigate(role === "admin" ? "/admin" : "/sell-medicine", {
        replace: true,
      });
    } catch (requestError) {
      setError(
        requestError.message === "Failed to fetch"
          ? "Cannot reach the server. Make sure the backend is running."
          : requestError.message,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOnlineLogin = async () => {
    setError("");
    if (!email.trim() || !password || !cloudApiUrl.trim()) {
      setError("Enter the hosted API URL, email, and password.");
      return;
    }
    if (!window.pharmacyDesktop?.authenticateOnline) {
      setError("Online desktop sign-in is unavailable.");
      return;
    }

    setOnlineLoading(true);
    try {
      const data = await window.pharmacyDesktop.authenticateOnline({
        apiBaseUrl: cloudApiUrl.trim(),
        email: email.trim(),
        password,
        role,
      });
      if (!data.user || data.user.role !== role) {
        throw new Error("The hosted account does not have the requested role.");
      }

      if (rememberMe) {
        localStorage.setItem(
          credentialKey,
          JSON.stringify({ email: email.trim() }),
        );
      } else {
        localStorage.removeItem(credentialKey);
      }

      onLogin(data);
      navigate(role === "admin" ? "/admin" : "/sell-medicine", {
        replace: true,
      });
    } catch (requestError) {
      setError(
        requestError.message === "Failed to fetch"
          ? "Cannot reach the hosted API. Check the URL and internet connection."
          : requestError.message,
      );
    } finally {
      setOnlineLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-green-50 lg:grid-cols-[1.08fr_0.92fr]">
      <section className="relative hidden overflow-hidden bg-green-600 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "radial-gradient(circle at 2px 2px, rgba(21, 101, 66, 0.22) 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
        />
        <button
          type="button"
          onClick={() => navigate("/")}
          className="relative flex items-center gap-3 rounded-lg text-left text-white outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="Go to seller login"
        >
          <div className="grid h-11 w-11 place-items-center rounded-lg border border-white/40 bg-white/20">
            <Pill size={24} strokeWidth={2.2} />
          </div>
          <span className="text-2xl font-bold">Wereb Pharmacy</span>
        </button>

        <div className="relative max-w-xl">
          <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-lg bg-[#f2c94c] text-[#12372a]">
            <ShieldCheck size={30} />
          </div>
          <h1 className="text-5xl leading-[1.08] font-bold text-white xl:text-6xl">
            Care you can trust, management you can rely on.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-green-950">
            Secure access to inventory, sales, and pharmacy operations.
          </p>
        </div>

        <p className="relative text-sm text-green-950">
          Wereb Pharmacy Management System
        </p>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[430px]">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="mb-10 flex items-center gap-3 rounded-lg text-left lg:hidden"
            aria-label="Go to seller login"
          >
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-green-500 text-white">
              <Pill size={21} />
            </div>
            <span className="text-xl font-bold text-green-800">
              Wereb Pharmacy
            </span>
          </button>

          <div>
            <p className="mb-2 text-sm font-bold uppercase tracking-[0.18em] text-green-600">
              {role === "admin" ? "Admin login" : "Seller login"}
            </p>
            <h2 className="text-3xl font-bold text-[#17352a] sm:text-4xl">
              Welcome back
            </h2>
            <p className="mt-3 text-sm text-slate-500">
              Sign in to manage your pharmacy workspace.
            </p>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@wereb.com"
                className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-green-500 focus:ring-3 focus:ring-green-500/10"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Password
              </label>
              <div className="relative">
                <LockKeyhole
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  size={18}
                />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="h-12 w-full rounded-lg border border-slate-300 bg-white py-3 pr-12 pl-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-green-500 focus:ring-3 focus:ring-green-500/10"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-600">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-green-500"
              />
              Remember email
            </label>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || onlineLoading}
              className="h-12 w-full rounded-lg bg-green-500 text-sm font-bold text-white shadow-[0_8px_20px_rgba(34,197,94,0.20)] transition hover:bg-green-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
            {isDesktop && (
              <div className="space-y-3 border-t border-slate-200 pt-5">
                <p className="text-xs leading-5 text-slate-500">
                  On a new desktop, sign in online first to provision your
                  account. Online sign-in renews the 72-hour offline access;
                  admin sign-in also pairs this desktop for synchronization.
                </p>
                <label className="block text-sm font-semibold text-slate-700">
                  Hosted API URL
                  <input
                    value={cloudApiUrl}
                    onChange={(event) => setCloudApiUrl(event.target.value)}
                    type="url"
                    placeholder="https://your-domain.com/api"
                    autoComplete="url"
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-green-500 focus:ring-3 focus:ring-green-500/10"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleOnlineLogin}
                  disabled={loading || onlineLoading}
                  className="h-11 w-full rounded-lg border border-green-600 text-sm font-bold text-green-700 hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {onlineLoading
                    ? "Verifying hosted account..."
                    : "Sign in online / renew offline access"}
                </button>
              </div>
            )}
          </form>

          <p className="mt-8 text-center text-xs text-slate-400">
            Authorized personnel only
          </p>
        </div>
      </section>
    </main>
  );
};

export default AuthPage;
