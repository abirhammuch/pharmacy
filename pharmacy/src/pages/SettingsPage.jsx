import { useCallback, useContext, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  LockKeyhole,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { AppContext } from "../context/AppContext";
import { apiUrl } from "../lib/api";

function SettingsPage() {
  const { auth, authWarning, showToast } = useContext(AppContext);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [syncStatus, setSyncStatus] = useState(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const isDesktop = Boolean(window.pharmacyDesktop?.isDesktop);

  const refreshSyncStatus = useCallback(async () => {
    if (!isDesktop) return;
    setSyncLoading(true);
    setSyncError("");
    try {
      const status = await window.pharmacyDesktop.getSyncStatus(auth.token);
      setSyncStatus(status);
    } catch (requestError) {
      setSyncError(requestError.message || "Unable to load synchronization status.");
    } finally {
      setSyncLoading(false);
    }
  }, [auth.token, isDesktop]);

  const connectCloud = async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSyncError("");
    setSyncMessage("");
    setSyncLoading(true);
    try {
      const result = await window.pharmacyDesktop.connectCloud({
        email: String(form.get("cloudEmail") || ""),
        password: String(form.get("cloudPassword") || ""),
        localToken: auth.token,
      });
      formElement.reset();
      setSyncMessage(result.message);
      showToast("success", result.message);
      await refreshSyncStatus();
    } catch (requestError) {
      const message =
        requestError.message || "Unable to connect cloud synchronization.";
      setSyncError(message);
      showToast("error", message);
    } finally {
      setSyncLoading(false);
    }
  };

  const syncNow = async () => {
    setSyncError("");
    setSyncMessage("");
    setSyncLoading(true);
    try {
      const status = await window.pharmacyDesktop.syncNow(auth.token);
      setSyncStatus(status);
      if (status.status === "error") {
        const message = status.lastError || "Synchronization failed.";
        setSyncError(message);
        showToast("error", message);
      } else {
        setSyncMessage("Synchronization check completed.");
        showToast("success", "Synchronization check completed.");
      }
    } catch (requestError) {
      const message = requestError.message || "Unable to synchronize now.";
      setSyncError(message);
      showToast("error", message);
    } finally {
      setSyncLoading(false);
    }
  };

  const disconnectCloud = async () => {
    setSyncError("");
    setSyncMessage("");
    setSyncLoading(true);
    try {
      const result = await window.pharmacyDesktop.disconnectCloud(auth.token);
      setSyncMessage(result.message);
      showToast("success", result.message);
      await refreshSyncStatus();
    } catch (requestError) {
      const message =
        requestError.message || "Unable to disconnect cloud synchronization.";
      setSyncError(message);
      showToast("error", message);
    } finally {
      setSyncLoading(false);
    }
  };

  const retryConflict = async (operationId) => {
    const conflict = syncStatus?.conflicts?.find(
      (item) => item.operationId === operationId,
    );
    const isInventory = conflict?.operationType === "inventory";
    const isExpense = conflict?.operationType === "expense";
    if (isInventory && !window.confirm(
      "Apply this desktop inventory change over the cloud catalog after your review? Cloud stock must still match the recorded before-quantity.",
    )) {
      return;
    }
    if (isExpense && !window.confirm(
      "Apply this desktop expense over the latest cloud version after your review?",
    )) {
      return;
    }
    setSyncError("");
    setSyncLoading(true);
    try {
      const response = await fetch(
        apiUrl(`/sync/local/conflicts/${operationId}/retry`),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${auth.token}`,
          },
          body: JSON.stringify({
            confirmLocalDataWins: isInventory || isExpense,
          }),
        },
      );
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("The server returned an invalid response.");
      }
      if (!response.ok) throw new Error(data.message || "Unable to retry operation.");
      const status = await window.pharmacyDesktop.syncNow(auth.token);
      if (status.status === "error") {
        throw new Error(status.lastError || "Synchronization failed.");
      }
      await refreshSyncStatus();
      showToast("success", "Conflict retry synchronized successfully.");
    } catch (requestError) {
      const message = requestError.message || "Unable to retry operation.";
      setSyncError(message);
      showToast("error", message);
    } finally {
      setSyncLoading(false);
    }
  };

  useEffect(() => {
    if (!isDesktop) return undefined;
    let active = true;
    window.pharmacyDesktop
      .getSyncStatus(auth.token)
      .then((status) => {
        if (active) setSyncStatus(status);
      })
      .catch((requestError) => {
        if (active) {
          setSyncError(
            requestError.message || "Unable to load synchronization status.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [auth.token, isDesktop]);

  const changePassword = async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const currentPassword = String(form.get("currentPassword") || "");
    const newPassword = String(form.get("newPassword") || "");
    const confirmPassword = String(form.get("confirmPassword") || "");

    setError("");
    setSuccess("");
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      showToast("error", "New password and confirmation do not match.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(
        apiUrl("/users/me/password"),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${auth.token}`,
          },
          body: JSON.stringify({ currentPassword, newPassword }),
        },
      );
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(data.message || "Unable to update password.");
      }

      formElement.reset();
      setSuccess(data.message);
      showToast("success", data.message);
    } catch (requestError) {
      const message =
        requestError.message === "Failed to fetch"
          ? "Cannot reach the server. Make sure the backend is running."
          : requestError.message;
      setError(message);
      showToast("error", message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[960px]">
      <div className="mb-6">
        <p className="text-sm font-medium text-green-600">Account settings</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
          Settings
        </h1>
      </div>

      {isDesktop && (
        <section className="mb-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-50 text-blue-700">
              <Cloud size={20} />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Cloud synchronization</h2>
              <p className="mt-1 text-xs text-slate-500">
                Pair with a trusted hosted API using an administrator account.
              </p>
            </div>
          </div>

          {syncError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {syncError}
            </div>
          )}
          {syncMessage && (
            <div
              role="status"
              className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
            >
              {syncMessage}
            </div>
          )}
          {authWarning && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
            >
              {authWarning}
            </div>
          )}

          <div className="mb-4 rounded-lg bg-slate-50 p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-700">Status</span>
              <span className="capitalize text-slate-600">
                {syncStatus?.status || "Loading"}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Last successful sync:{" "}
              {syncStatus?.lastSyncAt
                ? new Date(syncStatus.lastSyncAt).toLocaleString()
                : "Never"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Waiting operations: {syncStatus?.pending ?? 0}
            </p>
            {syncStatus?.lastError && !syncError && (
              <p className="mt-2 text-xs text-red-700">{syncStatus.lastError}</p>
            )}
          </div>

          <form onSubmit={connectCloud} className="space-y-3">
            <label className="block text-sm font-medium text-slate-700">
              Cloud admin email
              <input
                name="cloudEmail"
                type="email"
                required
                autoComplete="username"
                className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Cloud admin password
              <input
                name="cloudPassword"
                type="password"
                required
                autoComplete="current-password"
                className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              />
            </label>
            <p className="text-xs text-slate-500">
              The password is sent to the configured pharmacy service and is not
              saved. The device token is encrypted with Windows secure storage.
            </p>
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={syncNow}
                disabled={syncLoading}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw size={16} />
                Sync now
              </button>
              <button
                type="submit"
                disabled={syncLoading}
                className="h-10 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {syncLoading ? "Connecting..." : "Connect / reconnect"}
              </button>
              <button
                type="button"
                onClick={disconnectCloud}
                disabled={syncLoading || syncStatus?.status === "disconnected"}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                <Unplug size={16} />
                Disconnect
              </button>
            </div>
          </form>

          {syncStatus?.conflicts?.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-5">
              <h3 className="mb-3 flex items-center gap-2 font-semibold text-amber-800">
                <AlertTriangle size={18} />
                Operations needing admin review
              </h3>
              <ul className="space-y-3">
                {syncStatus.conflicts.map((conflict) => {
                  const isInventory = conflict.operationType === "inventory";
                  const isExpense = conflict.operationType === "expense";
                  return (
                    <li
                      key={conflict.operationId}
                      className="rounded-lg border border-amber-200 bg-amber-50 p-3"
                    >
                      <p className="text-sm font-semibold text-slate-800">
                        {conflict.lastError || "Cloud rejected this operation"}
                      </p>
                      <p className="mt-1 break-all text-xs text-slate-500">
                        {conflict.lastErrorCode || conflict.operationType} ·{" "}
                        {conflict.operationId} · {conflict.attempts} attempts
                      </p>
                      <button
                        type="button"
                        onClick={() => retryConflict(conflict.operationId)}
                        disabled={syncLoading}
                        className="mt-3 inline-flex items-center gap-2 rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 disabled:opacity-50"
                      >
                        <CheckCircle2 size={14} />
                        {isInventory
                          ? "Apply desktop inventory after review"
                          : isExpense
                            ? "Apply desktop expense after review"
                            : "Retry after resolving cloud stock / price"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className="max-w-2xl rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-green-50 text-green-700">
            <LockKeyhole size={20} />
          </div>
          <div>
            <h2 className="font-bold text-slate-900">Change admin password</h2>
            <p className="mt-1 text-xs text-slate-500">
              Verify your current password before choosing a new one.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}
        {success && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
          >
            {success}
          </div>
        )}

        <form onSubmit={changePassword} className="space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            Current password
            <input
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            New password
            <input
              name="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Confirm new password
            <input
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </label>
          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-green-600 px-5 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Updating..." : "Update password"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default SettingsPage;
