import { useMemo } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarClock,
  CircleDollarSign,
  PackagePlus,
  ShoppingCart,
  TrendingUp,
  Users,
} from "lucide-react";
import dummyDrugs from "../assets/dummyDrugs";

const sales = [
  { day: "Mon", value: 58 },
  { day: "Tue", value: 72 },
  { day: "Wed", value: 49 },
  { day: "Thu", value: 82 },
  { day: "Fri", value: 68 },
  { day: "Sat", value: 91 },
  { day: "Sun", value: 76 },
];

function DashboardPage({ onNavigate }) {
  const drugs = useMemo(() => {
    try {
      const saved = localStorage.getItem("pharmacy-inventory");
      return saved ? JSON.parse(saved) : dummyDrugs;
    } catch {
      return dummyDrugs;
    }
  }, []);

  const stockUnits = drugs.reduce((sum, drug) => sum + Number(drug.quantity || 0), 0);
  const stockValue = drugs.reduce(
    (sum, drug) => sum + Number(drug.quantity || 0) * Number(drug.sellingPrice || 0),
    0,
  );
  const lowStock = drugs.filter((drug) => drug.status === "Low Stock");
  const outOfStock = drugs.filter((drug) => drug.status === "Out of Stock");
  const attentionItems = [...lowStock, ...outOfStock].slice(0, 5);

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-600">Pharmacy management</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Here is today’s pharmacy overview.</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("Add Medicine")}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
        >
          <PackagePlus size={18} />
          Add Medicine
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={Boxes}
          label="Total medicines"
          value={drugs.length.toLocaleString()}
          note={`${stockUnits.toLocaleString()} units in stock`}
          tone="green"
        />
        <MetricCard
          icon={CircleDollarSign}
          label="Inventory value"
          value={`ETB ${stockValue.toLocaleString()}`}
          note="At selling price"
          tone="blue"
        />
        <MetricCard
          icon={AlertTriangle}
          label="Low stock"
          value={lowStock.length.toLocaleString()}
          note="Needs restocking"
          tone="amber"
        />
        <MetricCard
          icon={CalendarClock}
          label="Out of stock"
          value={outOfStock.length.toLocaleString()}
          note="Unavailable items"
          tone="red"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,.75fr)]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Sales overview</h2>
              <p className="mt-1 text-xs text-slate-500">Last 7 days</p>
            </div>
            <div className="flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              <TrendingUp size={14} />
              12.5%
            </div>
          </div>
          <div className="mt-8 flex h-52 items-end gap-3 sm:gap-5">
            {sales.map((item) => (
              <div key={item.day} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <div className="relative flex h-full w-full items-end justify-center rounded-md bg-slate-50">
                  <div
                    className="w-full max-w-12 rounded-t-md bg-green-500 transition-all"
                    style={{ height: `${item.value}%` }}
                  />
                </div>
                <span className="text-xs font-medium text-slate-500">{item.day}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Stock alerts</h2>
              <p className="mt-1 text-xs text-slate-500">Items needing attention</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("Inventory")}
              className="text-sm font-semibold text-green-600 hover:text-green-700"
            >
              View all
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {attentionItems.length > 0 ? (
              attentionItems.map((drug) => (
                <div key={drug.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{drug.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {drug.quantity} {drug.unit} remaining
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      drug.status === "Out of Stock"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {drug.status}
                  </span>
                </div>
              ))
            ) : (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                No stock alerts
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="mt-5 grid gap-4 sm:grid-cols-3">
        <QuickAction
          icon={ShoppingCart}
          title="Create order"
          text="Process a customer sale"
          tone="green"
        />
        <QuickAction
          icon={Users}
          title="Customers"
          text="View customer records"
          tone="blue"
        />
        <QuickAction
          icon={Boxes}
          title="Manage inventory"
          text="Review all medicines"
          tone="amber"
          onClick={() => onNavigate("Inventory")}
        />
      </section>
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, note, tone }) {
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

function QuickAction({ icon: Icon, title, text, tone, onClick }) {
  const tones = {
    green: "bg-green-50 text-green-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-green-200 hover:bg-green-50/30"
    >
      <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg ${tones[tone]}`}>
        <Icon size={20} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-slate-900">{title}</p>
        <p className="mt-1 text-xs text-slate-500">{text}</p>
      </div>
      <ArrowRight size={17} className="text-slate-400" />
    </button>
  );
}

export default DashboardPage;
