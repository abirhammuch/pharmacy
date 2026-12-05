import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Pill,
  ShieldCheck,
  Stethoscope,
  LogIn,
} from "lucide-react";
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
      let data;
      let onlineError;
      if (isDesktop && window.pharmacyDesktop?.authenticateOnline) {
        try {
          data = await window.pharmacyDesktop.authenticateOnline({
            email: email.trim(),
            password,
            role,
          });
        } catch (requestError) {
          onlineError = requestError;
        }
      }

      if (!data) {
        const endpoint = role === "admin" ? "admin" : "login";
        const response = await fetch(apiUrl(`/users/${endpoint}`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const localData = await response.json();
        if (!response.ok) {
          const message = localData.message || "Unable to sign in.";
          throw new Error(
            onlineError && onlineError.message !== message
              ? `${message}. Hosted sign-in also failed: ${onlineError.message}`
              : message,
          );
        }
        data = localData;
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

  return (
    <main className="auth-page">
      <section className="auth-showcase">
        <div className="auth-showcase-shade" />
        <div className="pharmacy-shelf" aria-hidden="true">
          <div className="shelf shelf-one">
            <i /><i /><i /><i /><i /><i />
          </div>
          <div className="shelf shelf-two">
            <i /><i /><i /><i /><i />
          </div>
          <div className="medicine-bottle"><span /></div>
          <div className="blister blister-one" /><div className="blister blister-two" />
          <span className="tablet tablet-one" /><span className="tablet tablet-two" />
          <span className="tablet tablet-three" /><span className="tablet tablet-four" />
        </div>

        <button
          type="button"
          onClick={() => navigate("/")}
          className="auth-brand"
          aria-label="Go to seller login"
        >
          <svg className="auth-brand-mark" viewBox="0 0 64 64" aria-hidden="true">
            <path d="M32 5c8 0 14 6 14 14 0 5-3 10-7 12v10H25V31c-5-2-8-7-8-12C17 11 24 5 32 5Z" fill="white" />
            <path d="M25 36H15c-7 0-12-5-12-12 0 13 7 20 18 20h4v7h14v-7h4c11 0 18-7 18-20 0 7-5 12-12 12H39v-7h-6v7h-8Z" fill="white" />
            <path d="M29 30h6v22h-6z" fill="#38B683" />
          </svg>
          <span>
            <strong>Wereb Pharmacy</strong>
            <small>Management System</small>
          </span>
        </button>

        <div className="auth-showcase-copy">
          <h1>
            Care you can <em>trust,</em><br />
            management you<br />
            can <em>rely on.</em>
          </h1>
          <p>Secure access to inventory, sales, and<br className="hidden xl:block" /> pharmacy operations.</p>
          <div className="auth-benefits">
            <div><span><ShieldCheck size={28} /></span><b>Secure<br />Access</b></div>
            <div><span><BarChart3 size={29} /></span><b>Real-time<br />Insights</b></div>
            <div><span><Stethoscope size={29} /></span><b>Better<br />Healthcare</b></div>
          </div>
        </div>

        <p className="auth-showcase-footer">
          <span>Wereb Pharmacy Management System</span>
          <span>© 2025. All rights reserved.</span>
        </p>
      </section>

      <section className="auth-login-side">
        <div className="auth-card">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="auth-mobile-brand"
            aria-label="Go to seller login"
          >
            <Pill size={21} />
            <span>Wereb Pharmacy</span>
          </button>

          <div className="auth-card-heading">
            <div className="auth-card-emblem">
              <svg viewBox="0 0 64 64" aria-hidden="true">
                <path d="M27 7h10v15h15v10H37v15H27V32H12V22h15Z" fill="#2FB181" />
                <path d="M12 36h7c3 10 8 14 16 14 8 0 13-5 15-14h6c-2 13-10 21-21 21S14 49 12 36Z" fill="#1C9B74" />
              </svg>
            </div>
            <div className="auth-card-rule">
              <span />
              <b>{role === "admin" ? "ADMIN LOGIN" : "SELLER LOGIN"}</b>
              <span />
            </div>
            <h2>Welcome back</h2>
            <p>Sign in to manage your pharmacy workspace.</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="auth-field">
              <label
                htmlFor="email"
              >
                <Mail size={16} fill="currentColor" />
                Email address
              </label>
              <div className="auth-input-wrap">
                <Mail size={18} />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={role === "admin" ? "admin@gmail.com" : "seller@gmail.com"}
                />
              </div>
            </div>

            <div className="auth-field">
              <label
                htmlFor="password"
              >
                <LockKeyhole size={16} fill="currentColor" />
                Password
              </label>
              <div className="auth-input-wrap">
                <LockKeyhole size={18} />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <label className="auth-remember">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
              />
              Remember email
            </label>

            {error && (
              <div
                role="alert"
                className="auth-error"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="auth-submit"
            >
              <LogIn size={18} />
              {loading ? "Signing in..." : "Sign in"}
            </button>
            {isDesktop && (
              <div className="auth-desktop-note">
                <ShieldCheck size={17} />
                <p>
                  Sign in with your seller or admin account. The desktop checks it online
                  when possible and uses previously authorized local access when offline.
                </p>
              </div>
            )}
          </form>

          <div className="auth-card-divider"><span>or</span></div>
          <div className="auth-role-switch">
            <ShieldCheck size={18} />
            <p>
              {role === "admin"
                ? <>Need seller access? <Link to="/login">Sign in as seller</Link></>
                : <>Are you an admin? <Link to="/admin/login">Sign in as admin</Link></>}
            </p>
          </div>
          <p className="auth-personnel"><LockKeyhole size={13} /> Authorized personnel only</p>
        </div>
      </section>
    </main>
  );
};

export default AuthPage;
