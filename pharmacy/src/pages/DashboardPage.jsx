import { useContext, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarClock,
  CircleDollarSign,
  PackagePlus,
  ShoppingCart,
  Users,
} from "lucide-react";
import { AppContext } from "../context/AppContext";

function DashboardPage({ onNavigate }) {
  const { auth } = useContext(AppContext);
  const [drugs, setDrugs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadDashboard = async () => {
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
          throw new Error(data.message || "Unable to load dashboard data.");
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

    loadDashboard();
  }, [auth.user?.role]);

  const stockUnits = drugs.reduce(
    (sum, drug) => sum + Number(drug.quantity || 0),
    0,
  );
  const stockValue = drugs.reduce(
    (sum, drug) =>
      sum + Number(drug.quantity || 0) * Number(drug.sellingPrice || 0),
    0,
  );
  const lowStock = drugs.filter((drug) => drug.status === "Low Stock");
  const outOfStock = drugs.filter((drug) => drug.status === "Out of Stock");
  const attentionItems = [...lowStock, ...outOfStock].slice(0, 5);

  const categoryDistribution = useMemo(() => {
    const totals = drugs.reduce((categories, drug) => {
      const category = drug.category || "Other";
      categories[category] =
        (categories[category] || 0) + Number(drug.quantity || 0);
      return categories;
    }, {});

    return Object.entries(totals)
      .sort(([, first], [, second]) => second - first)
      .slice(0, 7);
  }, [drugs]);

  const maxCategoryUnits = Math.max(
    1,
    ...categoryDistribution.map(([, units]) => units),
  );

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-600">
            Pharmacy management
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Here is today’s pharmacy overview.
          </p>
        </div>
        {auth.user?.role === "admin" && (
          <button
            type="button"
            onClick={() => onNavigate("Add Medicine")}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
          >
            <PackagePlus size={18} />
            Add Medicine
          </button>
        )}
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
              <h2 className="text-base font-bold text-slate-900">
                Inventory distribution
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Stock units by category
              </p>
            </div>
            <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
              Live data
            </span>
          </div>
          <div className="mt-8 space-y-4">
            {loading ? (
              <p className="py-16 text-center text-sm text-slate-500">
                Loading inventory data...
              </p>
            ) : categoryDistribution.length > 0 ? (
              categoryDistribution.map(([category, units]) => (
                <div key={category}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">
                      {category}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {units.toLocaleString()} units
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-green-500"
                      style={{ width: `${(units / maxCategoryUnits) * 100}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="py-16 text-center text-sm text-slate-500">
                No inventory data
              </p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Stock alerts
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Items needing attention
              </p>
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
                <div
                  key={drug._id || drug.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {drug.name}
                    </p>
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
        <div
          className={`grid h-10 w-10 place-items-center rounded-lg ${tones[tone]}`}
        >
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
      <div
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg ${tones[tone]}`}
      >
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
