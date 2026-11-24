import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  ChevronDown,
  Download,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import dummyDrugs from "../assets/dummyDrugs";

const statusStyles = {
  "In Stock": "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
  "Low Stock": "bg-amber-50 text-amber-700 ring-amber-600/10",
  "Out of Stock": "bg-rose-50 text-rose-700 ring-rose-600/10",
};

function InventoryPage() {
  const [drugs, setDrugs] = useState(dummyDrugs);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [status, setStatus] = useState("All statuses");
  const [showModal, setShowModal] = useState(false);

  const categories = useMemo(
    () => ["All categories", ...new Set(drugs.map((drug) => drug.category))],
    [drugs],
  );

  const filteredDrugs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return drugs.filter((drug) => {
      const matchesSearch =
        !query ||
        drug.name.toLowerCase().includes(query) ||
        drug.genericName.toLowerCase().includes(query) ||
        drug.brandName.toLowerCase().includes(query);
      const matchesCategory =
        category === "All categories" || drug.category === category;
      const matchesStatus = status === "All statuses" || drug.status === status;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [drugs, search, category, status]);

  const summary = {
    total: drugs.length,
    stockUnits: drugs.reduce((sum, drug) => sum + drug.quantity, 0),
    low: drugs.filter((drug) => drug.status === "Low Stock").length,
    out: drugs.filter((drug) => drug.status === "Out of Stock").length,
  };

  const addMedicine = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const quantity = Number(form.get("quantity"));
    const minStock = Number(form.get("minStock"));
    const nextStatus =
      quantity === 0 ? "Out of Stock" : quantity <= minStock ? "Low Stock" : "In Stock";
    setDrugs((current) => [
      ...current,
      {
        id: Date.now(),
        name: form.get("name"),
        genericName: form.get("genericName"),
        brandName: form.get("brandName") || form.get("name"),
        category: form.get("category"),
        type: "Tablet",
        strength: form.get("strength"),
        manufacturer: form.get("manufacturer"),
        batchNumber: form.get("batchNumber"),
        purchasePrice: Number(form.get("purchasePrice")),
        sellingPrice: Number(form.get("sellingPrice")),
        quantity,
        unit: "Tablet",
        minStock,
        manufactureDate: "2026-01-01",
        expiryDate: form.get("expiryDate"),
        supplier: "New Supplier",
        status: nextStatus,
      },
    ]);
    setShowModal(false);
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-600">Pharmacy management</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Inventory</h1>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-green-700"
        >
          <Plus size={18} />
          Add Medicine
        </button>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard icon={Boxes} label="Total medicines" value={summary.total} tone="green" />
        <SummaryCard icon={Boxes} label="Stock units" value={summary.stockUnits.toLocaleString()} tone="blue" />
        <SummaryCard icon={AlertTriangle} label="Low stock" value={summary.low} tone="amber" />
        <SummaryCard icon={AlertTriangle} label="Out of stock" value={summary.out} tone="red" />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search medicine..."
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="mr-1 text-slate-400" size={18} />
            <FilterSelect value={category} onChange={setCategory} options={categories} />
            <FilterSelect
              value={status}
              onChange={setStatus}
              options={["All statuses", "In Stock", "Low Stock", "Out of Stock"]}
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
              {filteredDrugs.map((drug) => (
                <tr key={drug.id} className="text-sm text-slate-700 transition hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <div className="font-semibold text-slate-900">{drug.name}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {drug.genericName} · {drug.strength}
                    </div>
                  </td>
                  <td className="px-5 py-4">{drug.category}</td>
                  <td className="px-5 py-4">
                    <span className="font-medium text-slate-600">{drug.batchNumber}</span>
                  </td>
                  <td className="px-5 py-4">
                    <span className="font-semibold text-slate-900">{drug.quantity}</span>
                    <span className="ml-1 text-xs text-slate-500">{drug.unit}</span>
                  </td>
                  <td className="px-5 py-4">ETB {drug.purchasePrice}</td>
                  <td className="px-5 py-4">ETB {drug.sellingPrice}</td>
                  <td className="px-5 py-4">{drug.expiryDate}</td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[drug.status]}`}>
                      {drug.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredDrugs.length === 0 && (
            <div className="px-5 py-12 text-center text-sm text-slate-500">
              No medicines match your filters.
            </div>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
          <span>Showing {filteredDrugs.length} of {drugs.length} medicines</span>
        </div>
      </section>

      {showModal && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4" onMouseDown={() => setShowModal(false)}>
          <form
            onSubmit={addMedicine}
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-900">Add medicine</h2>
              <button type="button" onClick={() => setShowModal(false)} className="rounded-md p-1 text-slate-400 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>
            <div className="grid gap-4 p-6 sm:grid-cols-2">
              <FormField label="Medicine name" name="name" required />
              <FormField label="Generic name" name="genericName" required />
              <FormField label="Brand name" name="brandName" />
              <FormField label="Category" name="category" required />
              <FormField label="Strength" name="strength" placeholder="500mg" required />
              <FormField label="Manufacturer" name="manufacturer" required />
              <FormField label="Batch number" name="batchNumber" required />
              <FormField label="Expiry date" name="expiryDate" type="date" required />
              <FormField label="Quantity" name="quantity" type="number" min="0" defaultValue="0" required />
              <FormField label="Minimum stock" name="minStock" type="number" min="0" defaultValue="50" required />
              <FormField label="Purchase price" name="purchasePrice" type="number" min="0" step="0.01" required />
              <FormField label="Selling price" name="sellingPrice" type="number" min="0" step="0.01" required />
            </div>
            <div className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button type="button" onClick={() => setShowModal(false)} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600">
                Cancel
              </button>
              <button type="submit" className="h-10 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700">
                Add medicine
              </button>
            </div>
          </form>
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
      <div className={`grid h-11 w-11 place-items-center rounded-lg ${tones[tone]}`}>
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
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
    </div>
  );
}

function FormField({ label, name, type = "text", required, ...props }) {
  return (
    <label className="text-sm font-medium text-slate-700">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        {...props}
        className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
      />
    </label>
  );
}

export default InventoryPage;
