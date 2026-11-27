import { useContext, useEffect } from "react";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { AppContext } from "../context/AppContext";

function ToastViewport() {
  const { toast, dismissToast } = useContext(AppContext);

  useEffect(() => {
    if (!toast) return undefined;
    const timeoutId = window.setTimeout(
      () => dismissToast(toast.id),
      5000,
    );
    return () => window.clearTimeout(timeoutId);
  }, [toast, dismissToast]);

  if (!toast) return null;

  const isError = toast.type === "error";
  const Icon = isError ? CircleAlert : CheckCircle2;

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={`fixed bottom-5 right-5 z-[100] flex w-[min(420px,calc(100vw-2.5rem))] items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${
        isError
          ? "border-red-200 bg-white text-red-800"
          : "border-emerald-200 bg-white text-emerald-800"
      }`}
    >
      <Icon
        size={20}
        className={`mt-0.5 shrink-0 ${isError ? "text-red-600" : "text-emerald-600"}`}
      />
      <p className="flex-1 text-sm font-medium">{toast.message}</p>
      <button
        type="button"
        onClick={() => dismissToast(toast.id)}
        aria-label="Dismiss notification"
        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      >
        <X size={16} />
      </button>
    </div>
  );
}

export default ToastViewport;
