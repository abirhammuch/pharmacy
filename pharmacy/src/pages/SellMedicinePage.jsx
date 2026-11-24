import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Minus,
  PackageSearch,
  Plus,
  ReceiptText,
  Search,
  ShoppingCart,
  Trash2,
  UserRound,
} from "lucide-react";
import dummyDrugs from "../assets/dummyDrugs";

function readInventory() {
  try {
    const saved = localStorage.getItem("pharmacy-inventory");
    const inventory = saved ? JSON.parse(saved) : dummyDrugs;
    return Array.isArray(inventory) ? inventory : dummyDrugs;
  } catch {
    return dummyDrugs;
  }
}

function SellMedicinePage({ onNavigate }) {
  const [drugs, setDrugs] = useState(readInventory);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [success, setSuccess] = useState("");
  const [recentSales, setRecentSales] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("pharmacy-sales") || "[]");
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const syncInventory = () => setDrugs(readInventory());
    window.addEventListener("storage", syncInventory);
    window.addEventListener("focus", syncInventory);
    return () => {
      window.removeEventListener("storage", syncInventory);
      window.removeEventListener("focus", syncInventory);
    };
  }, []);

  const availableDrugs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return drugs.filter((drug) => {
      const matchesSearch =
        !query ||
        [drug.name, drug.genericName, drug.brandName, drug.batchNumber]
          .some((value) => String(value || "").toLowerCase().includes(query));
      return matchesSearch && Number(drug.quantity) > 0;
    });
  }, [drugs, search]);

  const total = cart.reduce(
    (sum, item) => sum + Number(item.sellingPrice) * item.quantity,
    0,
  );

  const addToCart = (drug) => {
    setSuccess("");
    setCart((current) => {
      const existing = current.find((item) => item.id === drug.id);
      if (existing) {
        if (existing.quantity >= drug.quantity) return current;
        return current.map((item) =>
          item.id === drug.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [...current, { ...drug, quantity: 1 }];
    });
  };

  const changeQuantity = (drugId, amount) => {
    setCart((current) =>
      current
        .map((item) => {
          if (item.id !== drugId) return item;
          const stock = drugs.find((drug) => drug.id === drugId)?.quantity || 0;
          return { ...item, quantity: Math.min(stock, item.quantity + amount) };
        })
        .filter((item) => item.quantity > 0),
    );
  };

  const removeFromCart = (drugId) => {
    setCart((current) => current.filter((item) => item.id !== drugId));
  };

  const completeSale = () => {
    if (cart.length === 0) return;

    const updatedInventory = drugs.map((drug) => {
      const soldItem = cart.find((item) => item.id === drug.id);
      if (!soldItem) return drug;
      const quantity = Math.max(0, drug.quantity - soldItem.quantity);
      return {
        ...drug,
        quantity,
        status:
          quantity === 0
            ? "Out of Stock"
            : quantity <= drug.minStock
              ? "Low Stock"
              : "In Stock",
      };
    });

    const sale = {
      id: `SL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      date: new Date().toISOString(),
      customer: customer.trim() || "Walk-in customer",
      paymentMethod,
      items: cart.map((item) => ({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        price: item.sellingPrice,
        subtotal: item.quantity * item.sellingPrice,
      })),
      total,
    };

    let sales = [];
    try {
      sales = JSON.parse(localStorage.getItem("pharmacy-sales") || "[]");
    } catch {
      sales = [];
    }

    localStorage.setItem("pharmacy-inventory", JSON.stringify(updatedInventory));
    localStorage.setItem("pharmacy-sales", JSON.stringify([sale, ...sales]));
    setRecentSales([sale, ...sales]);
    setDrugs(updatedInventory);
    setCart([]);
    setCustomer("");
    setSuccess(`${sale.id} recorded successfully`);
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6">
        <p className="text-sm font-medium text-green-600">Point of sale</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Sell Medicine</h1>
        <p className="mt-1 text-sm text-slate-500">Select medicines and document the sale.</p>
      </div>

      {success && (
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-600 text-white">
            <Check size={16} />
          </span>
          Sale {success}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                value={search}
                onFocus={() => setDrugs(readInventory())}
                onChange={(event) => {
                  setDrugs(readInventory());
                  setSearch(event.target.value);
                }}
                placeholder="Search medicine..."
                className="h-11 w-full rounded-lg border border-slate-200 pl-10 pr-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              />
            </div>
          </div>
          <div className="max-h-[580px] overflow-y-auto p-4">
            {availableDrugs.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {availableDrugs.map((drug) => (
                  <button
                    type="button"
                    key={drug.id}
                    onClick={() => addToCart(drug)}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 text-left transition hover:border-green-300 hover:bg-green-50/40"
                  >
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-green-50 text-green-600">
                      <PackageSearch size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900">{drug.name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {drug.strength} · {drug.quantity} {drug.unit}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900">ETB {drug.sellingPrice}</p>
                      <Plus size={16} className="ml-auto mt-2 text-green-600" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="py-16 text-center text-sm text-slate-500">
                {search ? "No available medicines match your search." : "No medicines in stock are available for sale."}
              </div>
            )}
          </div>
        </section>

        <section className="h-fit rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-green-50 text-green-600">
              <ShoppingCart size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Sale cart</h2>
              <p className="text-xs text-slate-500">{cart.length} medicine types</p>
            </div>
          </div>

          <div className="max-h-[300px] overflow-y-auto px-5">
            {cart.length > 0 ? (
              cart.map((item) => (
                <div key={item.id} className="flex items-center gap-3 border-b border-slate-100 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      ETB {item.sellingPrice} each
                    </p>
                  </div>
                  <div className="flex items-center rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => changeQuantity(item.id, -1)}
                      className="grid h-8 w-8 place-items-center text-slate-500 hover:bg-slate-50"
                      aria-label={`Decrease ${item.name}`}
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-8 text-center text-sm font-semibold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => changeQuantity(item.id, 1)}
                      className="grid h-8 w-8 place-items-center text-slate-500 hover:bg-slate-50"
                      aria-label={`Increase ${item.name}`}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id)}
                    className="text-slate-400 hover:text-rose-600"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))
            ) : (
              <div className="py-10 text-center text-sm text-slate-500">
                No medicines added
              </div>
            )}
          </div>

          <div className="space-y-4 border-t border-slate-200 p-5">
            <label className="block text-sm font-medium text-slate-700">
              Customer (optional)
              <div className="relative mt-2">
                <UserRound className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input
                  value={customer}
                  onChange={(event) => setCustomer(event.target.value)}
                  placeholder="Customer name"
                  className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm font-normal outline-none focus:border-green-500"
                />
              </div>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Payment method
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-green-500"
              >
                <option>Cash</option>
                <option>Bank transfer</option>
                <option>Mobile payment</option>
                <option>Credit</option>
              </select>
            </label>
            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-sm font-medium text-slate-600">Total</span>
              <span className="text-xl font-bold text-slate-900">ETB {total.toLocaleString()}</span>
            </div>
            <button
              type="button"
              onClick={completeSale}
              disabled={cart.length === 0}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-green-600 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <ReceiptText size={18} />
              Complete sale
            </button>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate("Inventory")}
                className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                View updated inventory
              </button>
            )}
          </div>
        </section>
      </div>

      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">Recent sales</h2>
          <p className="mt-1 text-xs text-slate-500">Documented medicine sales</p>
        </div>
        {recentSales.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {recentSales.slice(0, 8).map((sale) => (
              <div key={sale.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{sale.id}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {sale.paymentMethod}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {sale.customer} · {sale.items.map((item) => `${item.name} × ${item.quantity}`).join(", ")}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="font-bold text-slate-900">ETB {Number(sale.total).toLocaleString()}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(sale.date).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            No recorded sales yet.
          </div>
        )}
      </section>
    </div>
  );
}

export default SellMedicinePage;
