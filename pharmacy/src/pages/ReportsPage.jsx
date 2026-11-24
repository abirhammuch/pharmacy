import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Download,
  Printer,
  TrendingUp,
  Boxes,
  CircleDollarSign,
} from "lucide-react";
import dummyDrugs from "../assets/dummyDrugs";

const statusStyles = {
  "In Stock": "bg-emerald-50 text-emerald-700",
  "Low Stock": "bg-amber-50 text-amber-700",
  "Out of Stock": "bg-rose-50 text-rose-700",
};

function ReportsPage({ onNavigate }) {
  const [period, setPeriod] = useState("This month");
  const drugs = useMemo(() => {
    try {
      const saved = localStorage.getItem("pharmacy-inventory");
      return saved ? JSON.parse(saved) : dummyDrugs;
    } catch {
      return dummyDrugs;
    }
  }, []);

  const stockUnits = drugs.reduce((sum, drug) => sum + Number(drug.quantity || 0), 0);
  const purchaseValue = drugs.reduce(
    (sum, drug) => sum + Number(drug.quantity || 0) * Number(drug.purchasePrice || 0),
    0,
  );
  const sellingValue = drugs.reduce(
    (sum, drug) => sum + Number(drug.quantity || 0) * Number(drug.sellingPrice || 0),
    0,
  );
  const lowStock = drugs.filter((drug) => drug.status === "Low Stock");
  const outOfStock = drugs.filter((drug) => drug.status === "Out of Stock");

  const categoryTotals = useMemo(() => {
    const totals = {};
    drugs.forEach((drug) => {
      totals[drug.category] = (totals[drug.category] || 0) + Number(drug.quantity || 0);
    });
    return Object.entries(totals).sort((a, b) => b[1] - a[1]);
  }, [drugs]);
  const maxCategoryUnits = Math.max(...categoryTotals.map(([, units]) => units), 1);

  const exportCsv = () => {
    const headers = [
      "Medicine",
      "Category",
      "Batch",
      "Quantity",
      "Unit",
      "Purchase Price",
      "Selling Price",
      "Expiry Date",
      "Status",
    ];
    const rows = drugs.map((drug) => [
      drug.name,
      drug.category,
      drug.batchNumber,
      drug.quantity,
      drug.unit,
      drug.purchasePrice,
      drug.sellingPrice,
      drug.expiryDate,
      drug.status,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "inventory-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-600">Analysis and records</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">View and export your pharmacy performance.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 outline-none focus:border-green-500"
          >
            <option>This month</option>
            <option>Last month</option>
            <option>This year</option>
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <Printer size={16} />
            Print
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-green-600 px-3 text-sm font-semibold text-white hover:bg-green-700"
          >
            <Download size={16} />
            Export
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ReportMetric
          icon={Boxes}
          label="Stock units"
          value={stockUnits.toLocaleString()}
          note={`${drugs.length} medicine types`}
          tone="green"
        />
        <ReportMetric
          icon={CircleDollarSign}
          label="Inventory value"
          value={`ETB ${sellingValue.toLocaleString()}`}
          note={`ETB ${purchaseValue.toLocaleString()} at purchase`}
          tone="blue"
        />
        <ReportMetric
          icon={AlertTriangle}
          label="Low stock"
          value={lowStock.length.toLocaleString()}
          note="Below minimum level"
          tone="amber"
        />
        <ReportMetric
          icon={CalendarDays}
          label="Out of stock"
          value={outOfStock.length.toLocaleString()}
          note="Unavailable medicines"
          tone="red"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(340px,.8fr)]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Stock by category</h2>
              <p className="mt-1 text-xs text-slate-500">{period} inventory distribution</p>
            </div>
            <TrendingUp size={20} className="text-green-600" />
          </div>
          <div className="mt-6 space-y-4">
            {categoryTotals.map(([category, units]) => (
              <div key={category}>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700">{category}</span>
                  <span className="text-slate-500">{units} units</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-green-500"
                    style={{ width: `${(units / maxCategoryUnits) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-slate-900">Inventory health</h2>
          <p className="mt-1 text-xs text-slate-500">Current stock status</p>
          <div className="mt-6 space-y-3">
            {[
              ["In Stock", drugs.filter((drug) => drug.status === "In Stock").length],
              ["Low Stock", lowStock.length],
              ["Out of Stock", outOfStock.length],
            ].map(([label, count]) => (
              <div key={label} className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
                <span className="text-sm font-medium text-slate-700">{label}</span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusStyles[label]}`}>
                  {count}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Inventory report</h2>
            <p className="mt-1 text-xs text-slate-500">Detailed medicine stock summary</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("Inventory")}
            className="text-sm font-semibold text-green-600 hover:text-green-700"
          >
            Open inventory
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">Medicine</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Quantity</th>
                <th className="px-5 py-3">Purchase value</th>
                <th className="px-5 py-3">Selling value</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {drugs.map((drug) => (
                <tr key={drug.id} className="text-sm text-slate-700">
                  <td className="px-5 py-4 font-semibold text-slate-900">{drug.name}</td>
                  <td className="px-5 py-4">{drug.category}</td>
                  <td className="px-5 py-4">{drug.quantity} {drug.unit}</td>
                  <td className="px-5 py-4">ETB {(Number(drug.quantity) * Number(drug.purchasePrice)).toLocaleString()}</td>
                  <td className="px-5 py-4">ETB {(Number(drug.quantity) * Number(drug.sellingPrice)).toLocaleString()}</td>
                  <td className="px-5 py-4">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[drug.status]}`}>
                      {drug.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ReportMetric({ icon: Icon, label, value, note, tone }) {
  const tones = {
    green: "bg-green-50 text-green-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-rose-50 text-rose-600",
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

export default ReportsPage;
