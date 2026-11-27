import { useContext, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Plus,
  Trash2,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { AppContext } from "../context/AppContext";
import { apiUrl } from "../lib/api";

const statusStyles = {
  "In Stock": "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
  "Low Stock": "bg-amber-50 text-amber-700 ring-amber-600/10",
  "Out of Stock": "bg-rose-50 text-rose-700 ring-rose-600/10",
};

const purchasePaymentTypes = [
  "Cash",
  "Credit",
  "Bank Transfer",
  "Mobile Money",
  "Card",
];

function matchesDatePeriod(dateValue, period) {
  if (period === "All time") return true;

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return false;

  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (period === "This week") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  } else if (period === "This month") {
    start.setDate(1);
  } else if (period === "This year") {
    start.setMonth(0, 1);
  }

  return date >= start && date <= now;
}

function InventoryPage({
  onNavigate,
  title = "Inventory",
  showOutOfStock = false,
}) {
  const { auth, showToast } = useContext(AppContext);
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
        const response = await fetch(apiUrl("/medicines"), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load inventory.");
        }

        const medicines = Array.isArray(data) ? data : [];
        setDrugs(
          showOutOfStock
            ? medicines
            : medicines.filter((drug) => Number(drug.quantity) > 0),
        );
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
  }, [auth.user?.role, showOutOfStock]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [status, setStatus] = useState("All statuses");
  const [datePeriod, setDatePeriod] = useState("All time");
  const [currentPage, setCurrentPage] = useState(1);
  const [editingDrug, setEditingDrug] = useState(null);
  const [deletingDrug, setDeletingDrug] = useState(null);
  const [actionError, setActionError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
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
      const matchesDate =
        !showOutOfStock ||
        matchesDatePeriod(drug.createdAt, datePeriod);
      return matchesSearch && matchesCategory && matchesStatus && matchesDate;
    });
  }, [drugs, search, category, status, datePeriod, showOutOfStock]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, category, status, datePeriod]);

  const totalPages = Math.max(1, Math.ceil(filteredDrugs.length / pageSize));
  const pageStart = (currentPage - 1) * pageSize;
  const paginatedDrugs = filteredDrugs.slice(pageStart, pageStart + pageSize);

  const getToken = () => {
    const tokenKey = auth.user?.role === "admin" ? "admintokn" : "sellertokn";
    return localStorage.getItem(tokenKey);
  };

  const exportInventory = () => {
    const headers = [
      "Medicine",
      "Generic Name",
      "Brand Name",
      "Category",
      "Batch",
      "Added Date",
      "Quantity",
      "Unit",
      "Purchase Price",
      "Purchase Payment Type",
      "Selling Price",
      "Expiry Date",
      "Status",
    ];
    const rows = filteredDrugs.map((drug) => [
      drug.name,
      drug.genericName,
      drug.brandName,
      drug.category,
      drug.batchNumber,
      drug.createdAt
        ? new Date(drug.createdAt).toLocaleDateString()
        : "",
      drug.quantity,
      drug.unit,
      drug.purchasePrice,
      drug.purchasePaymentType,
      drug.sellingPrice,
      drug.expiryDate,
      drug.status,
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
    link.download = "inventory.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const updateDrug = async (event) => {
    event.preventDefault();
    setActionError("");
    setActionLoading(true);

    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") || "").trim(),
      genericName: String(form.get("genericName") || "").trim(),
      brandName: String(form.get("brandName") || "").trim(),
      category: form.get("category") || editingDrug.category,
      type: editingDrug.type,
      manufacturer: editingDrug.manufacturer,
      unit: editingDrug.unit,
      strength: String(form.get("strength") || "").trim(),
      batchNumber: String(form.get("batchNumber") || "").trim(),
      quantity: Number(form.get("quantity")),
      purchasePrice: Number(form.get("purchasePrice")),
      purchasePaymentType: form.get("purchasePaymentType"),
      sellingPrice: Number(form.get("sellingPrice")),
      expiryDate: form.get("expiryDate"),
      minStock: Number(form.get("minStock")),
    };

    try {
      const response = await fetch(
        apiUrl(`/medicines/${editingDrug._id}`),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.message || "Unable to update medicine.");
      setDrugs((current) =>
        current
          .map((drug) => (drug._id === data._id ? data : drug))
          .filter(
            (drug) => showOutOfStock || Number(drug.quantity) > 0,
          ),
      );
      setEditingDrug(null);
      showToast("success", `${data.name} updated successfully.`);
    } catch (requestError) {
      setActionError(requestError.message);
      showToast("error", requestError.message);
    } finally {
      setActionLoading(false);
    }
  };

  const deleteDrug = async () => {
    setActionError("");
    setActionLoading(true);

    try {
      const response = await fetch(
        apiUrl(`/medicines/${deletingDrug._id}`),
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.message || "Unable to delete medicine.");
      setDrugs((current) =>
        current.filter((drug) => drug._id !== deletingDrug._id),
      );
      setDeletingDrug(null);
      showToast("success", data.message || "Medicine deleted successfully.");
    } catch (requestError) {
      setActionError(requestError.message);
      showToast("error", requestError.message);
    } finally {
      setActionLoading(false);
    }
  };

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
            {title}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("Purchase")}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-green-700"
        >
          <Plus size={18} />
          Purchase
        </button>
      </div>

      <div
        className={`mb-6 grid gap-4 sm:grid-cols-2 ${
          showOutOfStock ? "xl:grid-cols-4" : "xl:grid-cols-3"
        }`}
      >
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
        {showOutOfStock && (
          <SummaryCard
            icon={AlertTriangle}
            label="Out of stock"
            value={summary.out}
            tone="red"
          />
        )}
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
              ariaLabel="Filter by stock status"
              options={
                showOutOfStock
                  ? [
                      "All statuses",
                      "In Stock",
                      "Low Stock",
                      "Out of Stock",
                    ]
                  : ["All statuses", "In Stock", "Low Stock"]
              }
            />
            {showOutOfStock && (
              <FilterSelect
                value={datePeriod}
                onChange={setDatePeriod}
                ariaLabel="Filter by date added"
                options={[
                  "All time",
                  "Today",
                  "This week",
                  "This month",
                  "This year",
                ]}
              />
            )}
            <button
              type="button"
              onClick={exportInventory}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <Download size={16} />
              Export
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table
            className={`w-full text-left ${
              showOutOfStock ? "min-w-[1100px]" : "min-w-[980px]"
            }`}
          >
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">Medicine</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Batch</th>
                {showOutOfStock && (
                  <th className="px-5 py-3">Added date</th>
                )}
                <th className="px-5 py-3">Stock</th>
                <th className="px-5 py-3">Purchase</th>
                <th className="px-5 py-3">Payment type</th>
                <th className="px-5 py-3">Selling</th>
                <th className="px-5 py-3">Expiry date</th>
                <th className="px-5 py-3">Status</th>
                {auth.user?.role === "admin" && (
                  <th className="px-5 py-3 text-right">Actions</th>
                )}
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
                  {showOutOfStock && (
                    <td className="px-5 py-4">
                      {drug.createdAt
                        ? new Date(drug.createdAt).toLocaleDateString()
                        : "-"}
                    </td>
                  )}
                  <td className="px-5 py-4">
                    <span className="font-semibold text-slate-900">
                      {drug.quantity}
                    </span>
                    <span className="ml-1 text-xs text-slate-500">
                      {drug.unit}
                    </span>
                  </td>
                  <td className="px-5 py-4">ETB {drug.purchasePrice}</td>
                  <td className="px-5 py-4">
                    {drug.purchasePaymentType || "—"}
                  </td>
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
                  {auth.user?.role === "admin" && (
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError("");
                            setEditingDrug(drug);
                          }}
                          className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-green-50 hover:text-green-700"
                          aria-label={`Edit ${drug.name}`}
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError("");
                            setDeletingDrug(drug);
                          }}
                          className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700"
                          aria-label={`Delete ${drug.name}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  )}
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

      {editingDrug && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/40 p-4">
          <form
            onSubmit={updateDrug}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Edit medicine
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Update inventory details and stock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDrug(null)}
                className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close edit form"
              >
                ×
              </button>
            </div>

            {actionError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {actionError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <ModalField
                label="Medicine name"
                name="name"
                defaultValue={editingDrug.name}
                required
              />
              <ModalField
                label="Generic name"
                name="genericName"
                defaultValue={editingDrug.genericName}
                required
              />
              <ModalField
                label="Brand name"
                name="brandName"
                defaultValue={editingDrug.brandName}
              />
              <label className="block text-sm font-medium text-slate-700">
                Category
                <select
                  name="category"
                  defaultValue={editingDrug.category}
                  required
                  className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 outline-none focus:border-green-500"
                >
                  {[
                    "Pain Relief",
                    "Antibiotic",
                    "Vitamin",
                    "Cough and Cold",
                    "Cardiovascular",
                    "Antifungal",
                    "Antiseptic",
                  ].map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <ModalField
                label="Strength"
                name="strength"
                defaultValue={editingDrug.strength}
                required
              />
              <ModalField
                label="Batch number"
                name="batchNumber"
                defaultValue={editingDrug.batchNumber}
                required
              />
              <ModalField
                label="Quantity"
                name="quantity"
                type="number"
                min="0"
                defaultValue={editingDrug.quantity}
                required
              />
              <ModalField
                label="Minimum stock"
                name="minStock"
                type="number"
                min="0"
                defaultValue={editingDrug.minStock}
                required
              />
              <ModalField
                label="Purchase price"
                name="purchasePrice"
                type="number"
                min="0"
                step="0.01"
                defaultValue={editingDrug.purchasePrice}
                required
              />
              <label className="block text-sm font-medium text-slate-700">
                Purchase payment type
                <select
                  name="purchasePaymentType"
                  defaultValue={editingDrug.purchasePaymentType || ""}
                  required
                  className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
                >
                  <option value="" disabled>
                    Select payment type
                  </option>
                  {purchasePaymentTypes.map((paymentType) => (
                    <option key={paymentType}>{paymentType}</option>
                  ))}
                </select>
              </label>
              <ModalField
                label="Selling price"
                name="sellingPrice"
                type="number"
                min="0"
                step="0.01"
                defaultValue={editingDrug.sellingPrice}
                required
              />
              <ModalField
                label="Expiry date"
                name="expiryDate"
                type="date"
                defaultValue={
                  editingDrug.expiryDate
                    ? new Date(editingDrug.expiryDate)
                        .toISOString()
                        .slice(0, 10)
                    : ""
                }
                required
              />
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingDrug(null)}
                className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="h-10 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
              >
                {actionLoading ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingDrug && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/40 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Delete medicine?
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              {deletingDrug.name} will be permanently removed from inventory.
            </p>
            {actionError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {actionError}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingDrug(null)}
                className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteDrug}
                disabled={actionLoading}
                className="h-10 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {actionLoading ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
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

function ModalField({ label, name, type = "text", defaultValue, ...props }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input
        name={name}
        type={type}
        defaultValue={defaultValue ?? ""}
        {...props}
        className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
      />
    </label>
  );
}

function FilterSelect({ value, onChange, options, ariaLabel }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={ariaLabel}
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
