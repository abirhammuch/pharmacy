import { useContext, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { AppContext } from "../context/AppContext";

const statusStyles = {
  "In Stock": "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
  "Low Stock": "bg-amber-50 text-amber-700 ring-amber-600/10",
  "Out of Stock": "bg-rose-50 text-rose-700 ring-rose-600/10",
};

function InventoryPage({ onNavigate }) {
  const { auth } = useContext(AppContext);
  const [drugs, setDrugs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadInventory = async () => {
      setLoading(true);
      setError("");

      try {
        const tokenKey =
          auth.user?.role === "admin" ? "admintokn" : "sellertokn";
        const token = localStorage.getItem(tokenKey);
        const response = await fetch("http://localhost:5000/api/medicines", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load inventory.");
        }

        setDrugs(Array.isArray(data) ? data : []);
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

    loadInventory();
  }, [auth.user?.role]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [status, setStatus] = useState("All statuses");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const categories = useMemo(
    () => ["All categories", ...new Set(drugs.map((drug) => drug.category))],
    [drugs],
  );

  const filteredDrugs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return drugs.filter((drug) => {
      const matchesSearch =
        !query ||
        (drug.name || "").toLowerCase().includes(query) ||
        (drug.genericName || "").toLowerCase().includes(query) ||
        (drug.brandName || "").toLowerCase().includes(query);
      const matchesCategory =
        category === "All categories" || drug.category === category;
      const matchesStatus = status === "All statuses" || drug.status === status;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [drugs, search, category, status]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, category, status]);

  const totalPages = Math.max(1, Math.ceil(filteredDrugs.length / pageSize));
  const pageStart = (currentPage - 1) * pageSize;
  const paginatedDrugs = filteredDrugs.slice(pageStart, pageStart + pageSize);

  const summary = {
    total: drugs.length,
    stockUnits: drugs.reduce((sum, drug) => sum + drug.quantity, 0),
    low: drugs.filter((drug) => drug.status === "Low Stock").length,
    out: drugs.filter((drug) => drug.status === "Out of Stock").length,
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-600">
            Pharmacy management
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Inventory
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("Add Medicine")}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-green-700"
        >
          <Plus size={18} />
          Add Medicine
        </button>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          icon={Boxes}
          label="Total medicines"
          value={summary.total}
          tone="green"
        />
        <SummaryCard
          icon={Boxes}
          label="Stock units"
          value={summary.stockUnits.toLocaleString()}
          tone="blue"
        />
        <SummaryCard
          icon={AlertTriangle}
          label="Low stock"
          value={summary.low}
          tone="amber"
        />
        <SummaryCard
          icon={AlertTriangle}
          label="Out of stock"
          value={summary.out}
          tone="red"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={18}
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search medicine..."
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="mr-1 text-slate-400" size={18} />
            <FilterSelect
              value={category}
              onChange={setCategory}
              options={categories}
            />
            <FilterSelect
              value={status}
              onChange={setStatus}
              options={[
                "All statuses",
                "In Stock",
                "Low Stock",
                "Out of Stock",
              ]}
            />
            <button
              type="button"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <Download size={16} />
              Export
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">Medicine</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Batch</th>
                <th className="px-5 py-3">Stock</th>
                <th className="px-5 py-3">Purchase</th>
                <th className="px-5 py-3">Selling</th>
                <th className="px-5 py-3">Expiry date</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedDrugs.map((drug) => (
                <tr
                  key={drug._id || drug.id}
                  className="text-sm text-slate-700 transition hover:bg-slate-50/70"
                >
                  <td className="px-5 py-4">
                    <div className="font-semibold text-slate-900">
                      {drug.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {drug.genericName} · {drug.strength}
                    </div>
                  </td>
                  <td className="px-5 py-4">{drug.category}</td>
                  <td className="px-5 py-4">
                    <span className="font-medium text-slate-600">
                      {drug.batchNumber}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <span className="font-semibold text-slate-900">
                      {drug.quantity}
                    </span>
                    <span className="ml-1 text-xs text-slate-500">
                      {drug.unit}
                    </span>
                  </td>
                  <td className="px-5 py-4">ETB {drug.purchasePrice}</td>
                  <td className="px-5 py-4">ETB {drug.sellingPrice}</td>
                  <td className="px-5 py-4">
                    {drug.expiryDate
                      ? new Date(drug.expiryDate).toLocaleDateString()
                      : "-"}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[drug.status]}`}
                    >
                      {drug.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading && (
            <div className="px-5 py-12 text-center text-sm text-slate-500">
              Loading inventory...
            </div>
          )}
          {error && !loading && (
            <div className="px-5 py-12 text-center text-sm text-red-600">
              {error}
            </div>
          )}
          {!loading && !error && filteredDrugs.length === 0 && (
            <div className="px-5 py-12 text-center text-sm text-slate-500">
              No medicines match your filters.
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-slate-500">
            {filteredDrugs.length === 0
              ? "Showing 0 medicines"
              : `Showing ${pageStart + 1}-${Math.min(pageStart + pageSize, filteredDrugs.length)} of ${filteredDrugs.length} medicines`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={currentPage === 1 || loading}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft size={16} />
              Previous
            </button>
            <span className="min-w-20 text-center text-xs font-semibold text-slate-500">
              Page {Math.min(currentPage, totalPages)} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() =>
                setCurrentPage((page) => Math.min(totalPages, page + 1))
              }
              disabled={currentPage >= totalPages || loading}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, tone }) {
  const tones = {
    green: "bg-green-50 text-green-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-rose-50 text-rose-600",
  };
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div
        className={`grid h-11 w-11 place-items-center rounded-lg ${tones[tone]}`}
      >
        <Icon size={21} />
      </div>
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

function FilterSelect({ value, onChange, options }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 appearance-none rounded-lg border border-slate-200 bg-white py-0 pl-3 pr-9 text-sm font-medium text-slate-600 outline-none focus:border-green-500"
      >
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
        size={15}
      />
    </div>
  );
}

export default InventoryPage;
