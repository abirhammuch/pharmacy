import { useState } from "react";
import {
  ArrowLeft,
  Check,
  PackagePlus,
  Save,
} from "lucide-react";
import dummyDrugs from "../assets/dummyDrugs";

const categories = [
  "Pain Relief",
  "Antibiotic",
  "Vitamin",
  "Cough and Cold",
  "Cardiovascular",
  "Antifungal",
  "Antiseptic",
];

const medicineTypes = ["Tablet", "Capsule", "Syrup", "Injection", "Cream", "Drops"];

function AddMedicinePage({ onNavigate }) {
  const [saved, setSaved] = useState(false);

  const saveMedicine = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const quantity = Number(form.get("quantity"));
    const minStock = Number(form.get("minStock"));
    const medicine = {
      id: Date.now(),
      name: form.get("name"),
      genericName: form.get("genericName"),
      brandName: form.get("brandName") || form.get("name"),
      category: form.get("category"),
      type: form.get("type"),
      strength: form.get("strength"),
      manufacturer: form.get("manufacturer"),
      batchNumber: form.get("batchNumber"),
      purchasePrice: Number(form.get("purchasePrice")),
      sellingPrice: Number(form.get("sellingPrice")),
      quantity,
      unit: form.get("unit"),
      minStock,
      manufactureDate: form.get("manufactureDate"),
      expiryDate: form.get("expiryDate"),
      supplier: form.get("supplier"),
      status:
        quantity === 0
          ? "Out of Stock"
          : quantity <= minStock
            ? "Low Stock"
            : "In Stock",
    };

    let inventory = dummyDrugs;
    try {
      const savedInventory = localStorage.getItem("pharmacy-inventory");
      inventory = savedInventory ? JSON.parse(savedInventory) : dummyDrugs;
    } catch {
      inventory = dummyDrugs;
    }
    localStorage.setItem("pharmacy-inventory", JSON.stringify([...inventory, medicine]));
    setSaved(true);
  };

  return (
    <div className="mx-auto mb-8 max-w-[1120px] px-1 sm:px-2">
      <div className="mb-6">
        <button
          type="button"
          onClick={() => onNavigate("Inventory")}
          className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft size={16} />
          Back to inventory
        </button>
        <p className="text-sm font-medium text-green-600">Inventory management</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Add new medicine</h1>
        <p className="mt-2 text-sm text-slate-500">Enter the medicine details and stock information.</p>
      </div>

      {saved && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <div className="flex items-center gap-3 text-sm font-medium text-emerald-800">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-600 text-white">
              <Check size={16} />
            </span>
            Medicine added successfully
          </div>
          <button
            type="button"
            onClick={() => onNavigate("Inventory")}
            className="text-sm font-semibold text-emerald-700 hover:text-emerald-900"
          >
            View inventory
          </button>
        </div>
      )}

      <form onSubmit={saveMedicine}>
        <div className="space-y-7">
          <FormSection icon={PackagePlus} title="Medicine information" description="Basic identity and classification">
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Medicine name" name="name" placeholder="e.g. Paracetamol" required />
              <Field label="Generic name" name="genericName" placeholder="e.g. Acetaminophen" required />
              <Field label="Brand name (optional)" name="brandName" placeholder="e.g. Panadol" />
              <SelectField label="Category" name="category" options={categories} required />
              <SelectField label="Medicine type" name="type" options={medicineTypes} required />
              <Field label="Strength" name="strength" placeholder="e.g. 500mg" required />
            </div>
          </FormSection>

          <FormSection title="Manufacturer and supplier" description="Source and traceability details">
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Manufacturer" name="manufacturer" placeholder="Manufacturer name" required />
              <Field label="Supplier (optional)" name="supplier" placeholder="Supplier name" />
              <Field label="Batch number" name="batchNumber" placeholder="e.g. PCM001" required />
              <Field label="Manufacture date (optional)" name="manufactureDate" type="date" />
              <Field label="Expiry date" name="expiryDate" type="date" required />
            </div>
          </FormSection>

          <FormSection title="Pricing and stock" description="Set quantities, pricing, and stock alerts">
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              <Field label="Purchase price (ETB)" name="purchasePrice" type="number" min="0" step="0.01" placeholder="0.00" required />
              <Field label="Selling price (ETB)" name="sellingPrice" type="number" min="0" step="0.01" placeholder="0.00" required />
              <Field label="Opening quantity" name="quantity" type="number" min="0" placeholder="0" required />
              <SelectField label="Unit" name="unit" options={["Tablet", "Capsule", "Bottle", "Vial", "Tube", "Pack"]} required />
              <Field label="Minimum stock level" name="minStock" type="number" min="0" placeholder="50" required />
            </div>
          </FormSection>
        </div>

        <div className="mt-5 flex justify-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <button
            type="button"
            onClick={() => onNavigate("Inventory")}
            className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
          >
            <Save size={16} />
            Save medicine
          </button>
        </div>
      </form>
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
        <option value="" disabled>Select {label.toLowerCase()}</option>
        {options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

export default AddMedicinePage;
