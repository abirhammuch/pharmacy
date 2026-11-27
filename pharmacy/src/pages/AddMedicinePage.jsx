import { useContext, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Boxes,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  PackagePlus,
  Plus,
  Save,
  Search,
} from "lucide-react";
import { AppContext } from "../context/AppContext";
import { apiUrl } from "../lib/api";

const categories = [
  "Pain Relief",
  "Antibiotic",
  "Vitamin",
  "Cough and Cold",
  "Cardiovascular",
  "Antifungal",
  "Antiseptic",
];

const medicineTypes = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Injection",
  "Cream",
  "Drops",
];

const purchasePaymentTypes = [
  "Cash",
  "Credit",
  "Bank Transfer",
  "Mobile Money",
  "Card",
];

function matchesPurchaseDate(recordedAt, filter, startDate, endDate) {
  if (filter === "All time") return true;

  const date = new Date(recordedAt);
  if (Number.isNaN(date.getTime())) return false;

  if (filter === "Custom range") {
    const start = startDate ? new Date(`${startDate}T00:00:00`) : null;
    const end = endDate ? new Date(`${endDate}T23:59:59.999`) : null;
    return (!start || date >= start) && (!end || date <= end);
  }

  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (filter === "This week") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  } else if (filter === "This month") {
    start.setDate(1);
  } else if (filter === "This year") {
    start.setMonth(0, 1);
  }

  return date >= start && date <= now;
}

function AddMedicinePage() {
  const { auth, showToast } = useContext(AppContext);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [purchases, setPurchases] = useState([]);
  const [loadingPurchases, setLoadingPurchases] = useState(true);
  const [purchaseError, setPurchaseError] = useState("");
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [purchaseCategory, setPurchaseCategory] = useState("All categories");
  const [purchaseStatus, setPurchaseStatus] = useState("All statuses");
  const [purchaseDateFilter, setPurchaseDateFilter] = useState("All time");
  const [purchaseStartDate, setPurchaseStartDate] = useState("");
  const [purchaseEndDate, setPurchaseEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const formRef = useRef(null);
  const pageSize = 10;

  useEffect(() => {
    const loadPurchases = async () => {
      setLoadingPurchases(true);
      setPurchaseError("");
      try {
        const tokenKey =
          auth.user?.role === "admin" ? "admintokn" : "sellertokn";
        const token = localStorage.getItem(tokenKey);
        const response = await fetch(apiUrl("/medicines"), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Unable to load purchased stock.");
        }
        setPurchases(Array.isArray(data) ? data : []);
      } catch (requestError) {
        setPurchaseError(
          requestError.message === "Failed to fetch"
            ? "Cannot reach the server. Make sure the backend is running."
            : requestError.message,
        );
      } finally {
        setLoadingPurchases(false);
      }
    };

    loadPurchases();
  }, [auth.user?.role]);

  const saveMedicine = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const quantity = Number(form.get("quantity"));
    const minStock = Number(form.get("minStock"));
    const medicine = {
      name: String(form.get("name") || "").trim(),
      genericName: String(form.get("genericName") || "").trim(),
      brandName: String(form.get("brandName") || form.get("name") || "").trim(),
      category: form.get("category"),
      type: form.get("type"),
      strength: String(form.get("strength") || "").trim(),
      manufacturer: String(form.get("manufacturer") || "").trim(),
      batchNumber: String(form.get("batchNumber") || "").trim(),
      purchasePrice: Number(form.get("purchasePrice")),
      purchasePaymentType: form.get("purchasePaymentType"),
      sellingPrice: Number(form.get("sellingPrice")),
      quantity,
      unit: form.get("unit"),
      minStock,
      manufactureDate: form.get("manufactureDate") || undefined,
      expiryDate: form.get("expiryDate"),
      supplier: String(form.get("supplier") || "").trim(),
    };

    setSaved(false);
    setSaveError("");
    setSaving(true);

    try {
      const tokenKey = auth.user?.role === "admin" ? "admintokn" : "sellertokn";
      const token = localStorage.getItem(tokenKey);
      const response = await fetch(apiUrl("/medicines"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(medicine),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to save purchase.");
      }

      setSaved(true);
      formRef.current?.reset();
      setPurchases((current) => [data, ...current]);
      setPurchaseSearch("");
      setPurchaseCategory("All categories");
      setPurchaseStatus("All statuses");
      setPurchaseDateFilter("All time");
      setPurchaseStartDate("");
      setPurchaseEndDate("");
      setCurrentPage(1);
      setShowPurchaseForm(false);
      window.dispatchEvent(new CustomEvent("pharmacy:inventory-changed"));
      showToast("success", "Purchase recorded successfully.");
    } catch (requestError) {
      setSaveError(requestError.message);
      showToast("error", requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredPurchases = purchases.filter((medicine) => {
    const query = purchaseSearch.trim().toLowerCase();
    const matchesSearch =
      !query ||
      [medicine.name, medicine.genericName, medicine.batchNumber, medicine.supplier]
        .some((value) => String(value || "").toLowerCase().includes(query));
    const matchesCategory =
      purchaseCategory === "All categories" ||
      medicine.category === purchaseCategory;
    const matchesStatus =
      purchaseStatus === "All statuses" || medicine.status === purchaseStatus;
    const matchesDate = matchesPurchaseDate(
      medicine.createdAt,
      purchaseDateFilter,
      purchaseStartDate,
      purchaseEndDate,
    );
    return (
      matchesSearch &&
      matchesCategory &&
      matchesStatus &&
      matchesDate
    );
  });
  const purchaseCategories = [
    ...new Set(purchases.map((medicine) => medicine.category).filter(Boolean)),
  ].sort();
  const totalPages = Math.max(
    1,
    Math.ceil(filteredPurchases.length / pageSize),
  );
  const pageStart = (currentPage - 1) * pageSize;
  const paginatedPurchases = filteredPurchases.slice(
    pageStart,
    pageStart + pageSize,
  );

  const exportPurchases = () => {
    const headers = [
      "Medicine",
      "Generic Name",
      "Brand Name",
      "Category",
      "Batch",
      "Supplier",
      "Recorded Date",
      "Payment Type",
      "Quantity",
      "Unit",
      "Purchase Price",
      "Selling Price",
      "Expiry Date",
      "Status",
    ];
    const rows = filteredPurchases.map((medicine) => [
      medicine.name,
      medicine.genericName,
      medicine.brandName,
      medicine.category,
      medicine.batchNumber,
      medicine.supplier,
      medicine.createdAt
        ? new Date(medicine.createdAt).toLocaleDateString()
        : "",
      medicine.purchasePaymentType,
      medicine.quantity,
      medicine.unit,
      medicine.purchasePrice,
      medicine.sellingPrice,
      medicine.expiryDate
        ? new Date(medicine.expiryDate).toLocaleDateString()
        : "",
      medicine.status,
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
    link.download = "purchases.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto mb-8 max-w-[1440px] px-1 sm:px-2">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {showPurchaseForm && (
            <button
              type="button"
              onClick={() => setShowPurchaseForm(false)}
              className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft size={16} />
              Back to purchases
            </button>
          )}
          <p className="text-sm font-medium text-green-600">
            Inventory management
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            {showPurchaseForm ? "Add purchase" : "Purchase"}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {showPurchaseForm
              ? "Enter the medicine details and stock information."
              : "Review purchased medicine batches and incoming stock."}
          </p>
        </div>
        {!showPurchaseForm && (
          <button
            type="button"
            onClick={() => {
              setSaved(false);
              setSaveError("");
              setShowPurchaseForm(true);
            }}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
          >
            <Plus size={18} />
            Add purchase
          </button>
        )}
      </div>

      {!showPurchaseForm ? (
        <>
          {purchaseError && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
            >
              {purchaseError}
            </div>
          )}
          {saved && (
            <div className="mb-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-600 text-white">
                <Check size={16} />
              </span>
              Purchase recorded successfully
            </div>
          )}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4">
              <div>
                <h2 className="font-bold text-slate-900">Purchased drugs</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {filteredPurchases.length} of {purchases.length} medicine batches
                </p>
              </div>
              <div className="flex flex-col gap-2 md:flex-row md:flex-wrap">
                <div className="relative min-w-48 flex-1">
                  <Search
                    size={17}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={purchaseSearch}
                    onChange={(event) => {
                      setPurchaseSearch(event.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search medicine, batch, supplier..."
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
                  />
                </div>
                <select
                  aria-label="Filter purchases by category"
                  value={purchaseCategory}
                  onChange={(event) => {
                    setPurchaseCategory(event.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-green-500"
                >
                  <option>All categories</option>
                  {purchaseCategories.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter purchases by stock status"
                  value={purchaseStatus}
                  onChange={(event) => {
                    setPurchaseStatus(event.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-green-500"
                >
                  <option>All statuses</option>
                  <option>In Stock</option>
                  <option>Low Stock</option>
                  <option>Out of Stock</option>
                </select>
                <select
                  aria-label="Filter purchases by recorded date"
                  value={purchaseDateFilter}
                  onChange={(event) => {
                    setPurchaseDateFilter(event.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-green-500"
                >
                  <option>All time</option>
                  <option>Today</option>
                  <option>This week</option>
                  <option>This month</option>
                  <option>This year</option>
                  <option>Custom range</option>
                </select>
                {purchaseDateFilter === "Custom range" && (
                  <>
                    <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-500 focus-within:border-green-500">
                      From
                      <input
                        type="date"
                        aria-label="Purchase start date"
                        value={purchaseStartDate}
                        max={purchaseEndDate || undefined}
                        onChange={(event) => {
                          setPurchaseStartDate(event.target.value);
                          setCurrentPage(1);
                        }}
                        className="min-w-0 bg-transparent text-sm text-slate-700 outline-none"
                      />
                    </label>
                    <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-500 focus-within:border-green-500">
                      To
                      <input
                        type="date"
                        aria-label="Purchase end date"
                        value={purchaseEndDate}
                        min={purchaseStartDate || undefined}
                        onChange={(event) => {
                          setPurchaseEndDate(event.target.value);
                          setCurrentPage(1);
                        }}
                        className="min-w-0 bg-transparent text-sm text-slate-700 outline-none"
                      />
                    </label>
                  </>
                )}
                <button
                  type="button"
                  onClick={exportPurchases}
                  disabled={filteredPurchases.length === 0 || loadingPurchases}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download size={16} />
                  Export CSV
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1160px] text-left">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Medicine</th>
                    <th className="px-5 py-3 font-semibold">Batch</th>
                    <th className="px-5 py-3 font-semibold">Supplier</th>
                    <th className="px-5 py-3 font-semibold">Recorded date</th>
                    <th className="px-5 py-3 font-semibold">Payment type</th>
                    <th className="px-5 py-3 font-semibold">Quantity</th>
                    <th className="px-5 py-3 font-semibold">Purchase price</th>
                    <th className="px-5 py-3 font-semibold">Expiry date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingPurchases ? (
                    <tr>
                      <td colSpan="8" className="px-5 py-14 text-center text-sm text-slate-500">
                        Loading purchased drugs...
                      </td>
                    </tr>
                  ) : purchaseError ? (
                    <tr>
                      <td colSpan="8" className="px-5 py-14 text-center text-sm text-slate-500">
                        Purchased drugs could not be loaded.
                      </td>
                    </tr>
                  ) : paginatedPurchases.length > 0 ? (
                    paginatedPurchases.map((medicine) => (
                      <tr key={medicine._id || medicine.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <p className="text-sm font-semibold text-slate-900">{medicine.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {medicine.genericName} · {medicine.strength}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-700">
                          {medicine.batchNumber || "—"}
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-700">
                          {medicine.supplier || "—"}
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-700">
                          {medicine.createdAt
                            ? new Date(medicine.createdAt).toLocaleDateString()
                            : "—"}
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-700">
                          {medicine.purchasePaymentType || "—"}
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-700">
                          {medicine.quantity} {medicine.unit}
                        </td>
                        <td className="px-5 py-4 text-sm font-semibold text-slate-900">
                          ETB {Number(medicine.purchasePrice || 0).toLocaleString()}
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-700">
                          {medicine.expiryDate
                            ? new Date(medicine.expiryDate).toLocaleDateString()
                            : "—"}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="8" className="px-5 py-14 text-center">
                        <Boxes className="mx-auto text-slate-300" size={28} />
                        <p className="mt-3 text-sm font-semibold text-slate-700">
                          {purchases.length === 0
                            ? "No purchased drugs recorded yet."
                            : "No purchased drugs match the selected filters."}
                        </p>
                        {purchases.length === 0 && (
                          <button
                            type="button"
                            onClick={() => setShowPurchaseForm(true)}
                            className="mt-2 text-sm font-semibold text-green-600 hover:text-green-700"
                          >
                            Add your first purchase
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs text-slate-500">
                {filteredPurchases.length === 0
                  ? "Showing 0 purchases"
                  : `Showing ${pageStart + 1}-${Math.min(pageStart + pageSize, filteredPurchases.length)} of ${filteredPurchases.length} purchases`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentPage((page) => Math.max(1, page - 1))
                  }
                  disabled={currentPage === 1 || loadingPurchases}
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
                  disabled={currentPage >= totalPages || loadingPurchases}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </section>
        </>
      ) : (
        <>
          {saveError && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
            >
              {saveError}
            </div>
          )}
          <form ref={formRef} onSubmit={saveMedicine}>
        <div className="space-y-7">
          <FormSection
            icon={PackagePlus}
            title="Medicine information"
            description="Basic identity and classification"
          >
            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Medicine name"
                name="name"
                placeholder="e.g. Paracetamol"
                required
              />
              <Field
                label="Generic name"
                name="genericName"
                placeholder="e.g. Acetaminophen"
                required
              />
              <Field
                label="Brand name (optional)"
                name="brandName"
                placeholder="e.g. Panadol"
              />
              <SelectField
                label="Category"
                name="category"
                options={categories}
                required
              />
              <SelectField
                label="Medicine type"
                name="type"
                options={medicineTypes}
                required
              />
              <Field
                label="Strength"
                name="strength"
                placeholder="e.g. 500mg"
                required
              />
            </div>
          </FormSection>

          <FormSection
            title="Manufacturer and supplier"
            description="Source and traceability details"
          >
            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Manufacturer"
                name="manufacturer"
                placeholder="Manufacturer name"
                required
              />
              <Field
                label="Supplier (optional)"
                name="supplier"
                placeholder="Supplier name"
              />
              <Field
                label="Batch number"
                name="batchNumber"
                placeholder="e.g. PCM001"
                required
              />
              <Field
                label="Manufacture date (optional)"
                name="manufactureDate"
                type="date"
              />
              <Field
                label="Expiry date"
                name="expiryDate"
                type="date"
                required
              />
            </div>
          </FormSection>

          <FormSection
            title="Pricing and stock"
            description="Set quantities, pricing, and stock alerts"
          >
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              <Field
                label="Purchase price (ETB)"
                name="purchasePrice"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                required
              />
              <SelectField
                label="Payment type"
                name="purchasePaymentType"
                options={purchasePaymentTypes}
                required
              />
              <Field
                label="Selling price (ETB)"
                name="sellingPrice"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                required
              />
              <Field
                label="Opening quantity"
                name="quantity"
                type="number"
                min="0"
                placeholder="0"
                required
              />
              <SelectField
                label="Unit"
                name="unit"
                options={[
                  "Tablet",
                  "Capsule",
                  "Bottle",
                  "Vial",
                  "Tube",
                  "Pack",
                ]}
                required
              />
              <Field
                label="Minimum stock level"
                name="minStock"
                type="number"
                min="0"
                placeholder="50"
                required
              />
            </div>
          </FormSection>
        </div>

        <div className="mt-5 flex justify-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <button
            type="button"
            onClick={() => {
              setSaveError("");
              setShowPurchaseForm(false);
            }}
            className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save size={16} />
            {saving ? "Saving..." : "Save purchase"}
          </button>
        </div>
          </form>
        </>
      )}
    </div>
  );
}

function FormSection({ icon: Icon, title, description, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          {Icon && (
            <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-green-50 text-green-600">
              <Icon size={18} />
            </div>
          )}
          <div>
            <h2 className="text-sm font-bold text-slate-900">{title}</h2>
            <p className="mt-1 text-xs text-slate-500">{description}</p>
          </div>
        </div>
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

function Field({ label, name, type = "text", required, ...props }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        {...props}
        className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-green-500 focus:ring-2 focus:ring-green-100"
      />
    </label>
  );
}

function SelectField({ label, name, options, required }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <select
        name={name}
        required={required}
        defaultValue=""
        className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-100"
      >
        <option value="" disabled>
          Select {label.toLowerCase()}
        </option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

export default AddMedicinePage;
