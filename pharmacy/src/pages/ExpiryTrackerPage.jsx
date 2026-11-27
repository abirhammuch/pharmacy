import { useContext, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Download,
  Search,
  ShieldCheck,
} from "lucide-react";
import { AppContext } from "../context/AppContext";
import { apiUrl } from "../lib/api";

const DAY_MS = 24 * 60 * 60 * 1000;

function getExpiryInfo(expiryDate) {
  if (!expiryDate) {
    return { group: "Unknown", days: null, label: "No expiry date" };
  }

  const expiry = new Date(expiryDate);
  const today = new Date();
  expiry.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  const days = Math.ceil((expiry.getTime() - today.getTime()) / DAY_MS);

  if (days < 0) {
    return {
      group: "Expired",
      days,
      label: `${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} overdue`,
    };
  }
  if (days <= 30) {
    return {
      group: "Critical",
      days,
      label: days === 0 ? "Expires today" : `${days} days remaining`,
    };
  }
  if (days <= 90) {
    return { group: "Warning", days, label: `${days} days remaining` };
  }
  return { group: "Safe", days, label: `${days} days remaining` };
}

const statusStyles = {
  Expired: "bg-rose-50 text-rose-700 ring-rose-600/10",
  Critical: "bg-orange-50 text-orange-700 ring-orange-600/10",
  Warning: "bg-amber-50 text-amber-700 ring-amber-600/10",
  Safe: "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
};

function ExpiryTrackerPage({ onNavigate }) {
  const { auth } = useContext(AppContext);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All items");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    const loadMedicines = async () => {
      setLoading(true);
      setError("");
      try {
        const tokenKey =
          auth.user?.role === "admin" ? "admintokn" : "sellertokn";
        const token = localStorage.getItem(tokenKey);
        const response = await fetch(apiUrl("/medicines"), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Unable to load expiry records.");
        }
        setMedicines(Array.isArray(data) ? data : []);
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
    loadMedicines();
  }, [auth.user?.role]);

  const records = useMemo(
    () =>
      medicines.map((medicine) => ({
        ...medicine,
        expiryInfo: getExpiryInfo(medicine.expiryDate),
      })),
    [medicines],
  );

  const counts = useMemo(
    () => ({
      Expired: records.filter((record) => record.expiryInfo.group === "Expired")
        .length,
      Critical: records.filter(
        (record) => record.expiryInfo.group === "Critical",
      ).length,
      Warning: records.filter((record) => record.expiryInfo.group === "Warning")
        .length,
      Safe: records.filter((record) => record.expiryInfo.group === "Safe")
        .length,
    }),
    [records],
  );

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records
      .filter((record) => {
        const matchesSearch =
          !query ||
          record.name?.toLowerCase().includes(query) ||
          record.brandName?.toLowerCase().includes(query) ||
          record.genericName?.toLowerCase().includes(query) ||
          record.batchNumber?.toLowerCase().includes(query);
        const matchesFilter =
          filter === "All items" ||
          (filter === "Next 90 days"
            ? ["Expired", "Critical", "Warning"].includes(
                record.expiryInfo.group,
              )
            : record.expiryInfo.group === filter);
        return matchesSearch && matchesFilter;
      })
      .sort((left, right) => {
        if (!left.expiryDate) return 1;
        if (!right.expiryDate) return -1;
        return new Date(left.expiryDate) - new Date(right.expiryDate);
      });
  }, [records, search, filter]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const visiblePage = Math.min(currentPage, totalPages);
  const pageStart = (visiblePage - 1) * pageSize;
  const paginatedRecords = filteredRecords.slice(
    pageStart,
    pageStart + pageSize,
  );

  const exportRecords = () => {
    const headers = [
      "Medicine",
      "Batch",
      "Category",
      "Quantity",
      "Unit",
      "Expiry Date",
      "Status",
      "Days remaining",
    ];
    const rows = filteredRecords.map((record) => [
      record.name,
      record.batchNumber,
      record.category,
      record.quantity,
      record.unit,
      record.expiryDate
        ? new Date(record.expiryDate).toLocaleDateString()
        : "",
      record.expiryInfo.group,
      record.expiryInfo.days,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
          .join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "expiry-tracker.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-600">
            Inventory monitoring
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Expiry Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor medicines that are expiring or have already expired.
          </p>
        </div>
        <button
          type="button"
          onClick={exportRecords}
          disabled={loading || filteredRecords.length === 0}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download size={18} />
          Export report
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          icon={AlertTriangle}
          label="Expired"
          value={counts.Expired}
          note="Remove or return stock"
          tone="rose"
        />
        <SummaryCard
          icon={Clock3}
          label="Critical"
          value={counts.Critical}
          note="Expires within 30 days"
          tone="orange"
        />
        <SummaryCard
          icon={CalendarClock}
          label="Upcoming"
          value={counts.Warning}
          note="Expires within 31–90 days"
          tone="amber"
        />
        <SummaryCard
          icon={ShieldCheck}
          label="Safe"
          value={counts.Safe}
          note="More than 90 days left"
          tone="emerald"
        />
      </div>

      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search medicine or batch..."
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-800 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>
          <select
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setCurrentPage(1);
            }}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
          >
            <option>All items</option>
            <option>Next 90 days</option>
            <option>Expired</option>
            <option>Critical</option>
            <option>Warning</option>
            <option>Safe</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Medicine</th>
                <th className="px-5 py-3 font-semibold">Batch</th>
                <th className="px-5 py-3 font-semibold">Stock</th>
                <th className="px-5 py-3 font-semibold">Expiry date</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Time remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-5 py-16 text-center text-sm text-slate-500">
                    Loading expiry records...
                  </td>
                </tr>
              ) : filteredRecords.length > 0 ? (
                paginatedRecords.map((record) => (
                  <tr key={record._id || record.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => onNavigate("Inventory")}
                        className="text-left"
                      >
                        <p className="text-sm font-bold text-slate-900 hover:text-green-700">
                          {record.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {record.category} · {record.type}
                        </p>
                      </button>
                    </td>
                    <td className="px-5 py-4 text-sm font-medium text-slate-600">
                      {record.batchNumber || "—"}
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-700">
                      {record.quantity} {record.unit}
                    </td>
                    <td className="px-5 py-4 text-sm font-medium text-slate-700">
                      {record.expiryDate
                        ? new Date(record.expiryDate).toLocaleDateString()
                        : "Not set"}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[record.expiryInfo.group] || "bg-slate-100 text-slate-600"}`}
                      >
                        {record.expiryInfo.group}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`text-sm font-semibold ${
                          record.expiryInfo.group === "Expired"
                            ? "text-rose-700"
                            : record.expiryInfo.group === "Critical"
                              ? "text-orange-700"
                              : record.expiryInfo.group === "Warning"
                                ? "text-amber-700"
                                : "text-slate-600"
                        }`}
                      >
                        {record.expiryInfo.label}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="px-5 py-16 text-center">
                    <CheckCircle2 className="mx-auto text-emerald-500" size={28} />
                    <p className="mt-3 text-sm font-semibold text-slate-700">
                      No matching expiry records
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try a different search or status filter.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {filteredRecords.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-slate-500">
              Showing {pageStart + 1}-
              {Math.min(pageStart + pageSize, filteredRecords.length)} of{" "}
              {filteredRecords.length} medicines
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((page) => Math.max(1, page - 1))
                }
                disabled={visiblePage === 1 || loading}
                className="h-9 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <span className="min-w-20 text-center text-xs font-semibold text-slate-500">
                Page {visiblePage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((page) => Math.min(totalPages, page + 1))
                }
                disabled={visiblePage >= totalPages || loading}
                className="h-9 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, note, tone }) {
  const tones = {
    rose: "bg-rose-50 text-rose-600",
    orange: "bg-orange-50 text-orange-600",
    amber: "bg-amber-50 text-amber-600",
    emerald: "bg-emerald-50 text-emerald-600",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
        </div>
        <div className={`grid h-10 w-10 place-items-center rounded-lg ${tones[tone]}`}>
          <Icon size={20} />
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">{note}</p>
    </div>
  );
}

export default ExpiryTrackerPage;
