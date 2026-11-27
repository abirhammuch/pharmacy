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
import { apiUrl } from "../lib/api";

function formatCompactRevenue(revenue) {
  return revenue.toLocaleString(undefined, {
    notation: "compact",
    maximumFractionDigits: 1,
  });
}

function DashboardPage({ onNavigate }) {
  const { auth } = useContext(AppContext);
  const [drugs, setDrugs] = useState([]);
  const [sales, setSales] = useState([]);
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
        const headers = { Authorization: `Bearer ${token}` };
        const [medicineResponse, salesResponse] = await Promise.all([
          auth.user?.role === "admin"
            ? fetch(apiUrl("/medicines"), { headers })
            : Promise.resolve(null),
          fetch(apiUrl("/sales?all=true"), { headers }),
        ]);
        const [medicineData, salesData] = await Promise.all([
          medicineResponse
            ? medicineResponse.json()
            : Promise.resolve([]),
          salesResponse.json(),
        ]);

        if (medicineResponse && !medicineResponse.ok) {
          throw new Error(
            medicineData.message || "Unable to load dashboard data.",
          );
        }
        if (!salesResponse.ok) {
          throw new Error(
            salesData.message || "Unable to load sales analytics.",
          );
        }

        setDrugs(Array.isArray(medicineData) ? medicineData : []);
        setSales(Array.isArray(salesData) ? salesData : []);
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

  const analytics = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      const nextDate = new Date(date);
      nextDate.setDate(date.getDate() + 1);

      const daySales = sales.filter((sale) => {
        const saleDate = new Date(sale.date);
        return saleDate >= date && saleDate < nextDate;
      });

      return {
        label: date.toLocaleDateString(undefined, { weekday: "short" }),
        dateLabel: date.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }),
        revenue: daySales.reduce(
          (sum, sale) => sum + Number(sale.total || 0),
          0,
        ),
        units: daySales.reduce(
          (sum, sale) =>
            sum +
            (sale.items || []).reduce(
              (itemSum, item) => itemSum + Number(item.quantity || 0),
              0,
            ),
          0,
        ),
      };
    });
  }, [sales]);

  const maxRevenue = Math.max(1, ...analytics.map((day) => day.revenue));
  const isSeller = auth.user?.role === "seller";
  const salesRevenue = sales.reduce(
    (sum, sale) => sum + Number(sale.total || 0),
    0,
  );
  const salesUnits = sales.reduce(
    (sum, sale) =>
      sum +
      (sale.items || []).reduce(
        (itemSum, item) => itemSum + Number(item.quantity || 0),
        0,
      ),
    0,
  );

  if (isSeller) {
    return (
      <div className="mx-auto max-w-[1100px]">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-green-600">Seller workspace</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              My sales dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Your personal sales history and performance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("Sell Medicine")}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
          >
            <ShoppingCart size={18} />
            New sale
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

        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard
            icon={ShoppingCart}
            label="My sales"
            value={sales.length.toLocaleString()}
            note="All recorded sales"
            tone="green"
          />
          <MetricCard
            icon={CircleDollarSign}
            label="Sales value"
            value={`ETB ${salesRevenue.toLocaleString()}`}
            note="Across your sales"
            tone="blue"
          />
          <MetricCard
            icon={Boxes}
            label="Units sold"
            value={salesUnits.toLocaleString()}
            note="Across your sales"
            tone="amber"
          />
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,.7fr)]">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-slate-900">
              Revenue and units sold · last 7 days
            </h2>
            <div className="mt-5 flex h-60 items-end gap-2 sm:gap-4">
              {analytics.map((day) => (
                <div
                  key={day.dateLabel}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                >
                  <div
                    className="text-center text-[9px] leading-tight text-slate-600"
                    title={`ETB ${day.revenue.toLocaleString()} · ${day.units} units`}
                  >
                    <p className="whitespace-nowrap">
                      ETB {formatCompactRevenue(day.revenue)}
                    </p>
                    <p className="mt-0.5 whitespace-nowrap">{day.units} units</p>
                  </div>
                  <div className="flex h-40 w-full items-end rounded-lg bg-slate-50">
                    <div
                      className="w-full rounded-t-md bg-green-500"
                      style={{
                        height: `${day.revenue ? Math.max(5, (day.revenue / maxRevenue) * 100) : 2}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-600">
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="font-bold text-slate-900">Recent sales</h2>
              <button
                type="button"
                onClick={() => onNavigate("Sold Drugs")}
                className="text-sm font-semibold text-green-700"
              >
                View history
              </button>
            </div>
            {loading ? (
              <p className="p-5 text-sm text-slate-500">Loading sales...</p>
            ) : sales.length ? (
              <ul className="divide-y divide-slate-100">
                {sales.slice(0, 5).map((sale) => (
                  <li
                    key={sale._id || sale.saleId}
                    className="flex items-center justify-between gap-3 px-5 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        {sale.saleId}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {new Date(sale.date).toLocaleString()}
                      </p>
                    </div>
                    <span className="whitespace-nowrap text-sm font-semibold text-slate-800">
                      ETB {Number(sale.total || 0).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-sm text-slate-500">No sales recorded yet.</p>
            )}
          </section>
        </div>
      </div>
    );
  }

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
            onClick={() => onNavigate("Purchase")}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
          >
            <PackagePlus size={18} />
            Purchase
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
                Sales analytics
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Daily revenue and units sold over the last 7 days
              </p>
            </div>
            <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
              Live data
            </span>
          </div>
          <div className="mt-8">
            {loading ? (
              <p className="py-16 text-center text-sm text-slate-500">
                Loading sales analytics...
              </p>
            ) : (
              <>
                <div className="flex h-64 items-end gap-2 sm:gap-4">
                  {analytics.map((day) => (
                    <div
                      key={day.dateLabel}
                      className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                    >
                      <div className="group relative flex h-[210px] w-full flex-col items-center rounded-lg bg-slate-50 px-1 pt-2">
                        <div
                          className="text-center text-[9px] leading-tight text-slate-600"
                          title={`ETB ${day.revenue.toLocaleString()} · ${day.units} units`}
                        >
                          <p className="whitespace-nowrap">
                            ETB {formatCompactRevenue(day.revenue)}
                          </p>
                          <p className="mt-0.5 whitespace-nowrap">
                            {day.units} units
                          </p>
                        </div>
                        <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                          <div
                            className="w-full max-w-12 rounded-t-md bg-green-500 transition-all duration-500 group-hover:bg-green-600"
                            style={{
                              height: `${day.revenue > 0 ? Math.max(8, (day.revenue / maxRevenue) * 100) : 2}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-bold text-slate-700">
                          {day.label}
                        </p>
                        <p className="mt-0.5 hidden text-[10px] text-slate-400 sm:block">
                          {day.dateLabel}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>
                    {analytics.reduce((sum, day) => sum + day.units, 0)} units
                    sold
                  </span>
                  <span className="font-semibold text-slate-700">
                    ETB{" "}
                    {analytics
                      .reduce((sum, day) => sum + day.revenue, 0)
                      .toLocaleString()}{" "}
                    revenue
                  </span>
                </div>
              </>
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

      <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <QuickAction
          icon={ShoppingCart}
          title="Create order"
          text="Process a customer sale"
          tone="green"
          onClick={() => onNavigate("Sell Medicine")}
        />
        <QuickAction
          icon={Users}
          title={
            auth.user?.role === "admin" ? "Seller accounts" : "Sales history"
          }
          text={
            auth.user?.role === "admin"
              ? "Manage pharmacy seller accounts"
              : "Review completed sales"
          }
          tone="blue"
          onClick={() =>
            auth.user?.role === "admin"
              ? onNavigate("Seller Management")
              : onNavigate("Sold Drugs")
          }
        />
        <QuickAction
          icon={Boxes}
          title="Manage inventory"
          text="Review all medicines"
          tone="amber"
          onClick={() => onNavigate("Inventory")}
        />
        <QuickAction
          icon={CalendarClock}
          title="Expiry tracker"
          text="Review medicine expiry dates"
          tone="red"
          onClick={() => onNavigate("Expiry Tracker")}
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
    red: "bg-rose-50 text-rose-600",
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
