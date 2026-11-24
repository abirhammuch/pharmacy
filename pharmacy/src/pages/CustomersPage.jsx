import { useMemo, useState } from "react";
import { Search, Users, ShoppingBag, CircleDollarSign } from "lucide-react";

function readSales() {
  try {
    const sales = JSON.parse(localStorage.getItem("pharmacy-sales") || "[]");
    return Array.isArray(sales) ? sales : [];
  } catch {
    return [];
  }
}

function CustomersPage() {
  const [sales] = useState(readSales);
  const [search, setSearch] = useState("");

  const customers = useMemo(() => {
    const customerMap = new Map();
    sales.forEach((sale) => {
      const name = sale.customer?.trim() || "Walk-in customer";
      const key = name.toLowerCase();
      const customer = customerMap.get(key) || {
        name,
        salesCount: 0,
        totalSpent: 0,
        lastPurchase: null,
        medicines: 0,
      };
      customer.salesCount += 1;
      customer.totalSpent += Number(sale.total || 0);
      customer.medicines += (sale.items || []).reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0,
      );
      if (!customer.lastPurchase || new Date(sale.date) > new Date(customer.lastPurchase)) {
        customer.lastPurchase = sale.date;
      }
      customerMap.set(key, customer);
    });

    return [...customerMap.values()]
      .filter((customer) => customer.name.toLowerCase().includes(search.trim().toLowerCase()))
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }, [sales, search]);

  const totalSpent = customers.reduce((sum, customer) => sum + customer.totalSpent, 0);
  const totalSales = customers.reduce((sum, customer) => sum + customer.salesCount, 0);

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6">
        <p className="text-sm font-medium text-green-600">Customer records</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Customers</h1>
        <p className="mt-1 text-sm text-slate-500">
          View customer details and purchase history. This page is read-only.
        </p>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <SummaryCard icon={Users} label="Customers" value={customers.length.toLocaleString()} />
        <SummaryCard icon={ShoppingBag} label="Recorded sales" value={totalSales.toLocaleString()} />
        <SummaryCard icon={CircleDollarSign} label="Total purchases" value={`ETB ${totalSpent.toLocaleString()}`} />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">Customer list</h2>
            <p className="mt-1 text-xs text-slate-500">Customers are collected from completed sales.</p>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search customers..."
              className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>
        </div>

        {customers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Sales</th>
                  <th className="px-5 py-3">Medicines purchased</th>
                  <th className="px-5 py-3">Total spent</th>
                  <th className="px-5 py-3">Last purchase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((customer) => (
                  <tr key={customer.name} className="text-sm text-slate-700">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-green-50 text-sm font-bold text-green-700">
                          {customer.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="font-semibold text-slate-900">{customer.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4">{customer.salesCount}</td>
                    <td className="px-5 py-4">{customer.medicines}</td>
                    <td className="px-5 py-4 font-medium">ETB {customer.totalSpent.toLocaleString()}</td>
                    <td className="px-5 py-4">
                      {customer.lastPurchase
                        ? new Date(customer.lastPurchase).toLocaleDateString()
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-14 text-center">
            <Users className="mx-auto text-slate-300" size={30} />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              {search ? "No matching customers" : "No customer records yet"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {search
                ? "Try a different search."
                : "Customer records appear here after sales are completed."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-green-50 text-green-600">
        <Icon size={20} />
      </div>
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

export default CustomersPage;
