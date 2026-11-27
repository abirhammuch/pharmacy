import { useContext, useEffect, useMemo, useState } from "react";
import {
  Check,
  Minus,
  PackageSearch,
  Plus,
  ReceiptText,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { AppContext } from "../context/AppContext";
import { apiUrl } from "../lib/api";

async function readJsonResponse(response) {
  try {
    return await response.json();
  } catch {
    throw new Error(
      `The server returned an invalid response (HTTP ${response.status}).`,
    );
  }
}

function SellMedicinePage({ onNavigate }) {
  const { auth, showToast } = useContext(AppContext);
  const [drugs, setDrugs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saleError, setSaleError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [success, setSuccess] = useState("");
  const [recentSales, setRecentSales] = useState([]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setSaleError("");

      try {
        const tokenKey =
          auth.user?.role === "admin" ? "admintokn" : "sellertokn";
        const token = localStorage.getItem(tokenKey);
        const headers = { Authorization: `Bearer ${token}` };
        const [inventoryResponse, salesResponse] = await Promise.all([
          fetch(apiUrl("/medicines"), { headers }),
          fetch(apiUrl("/sales"), { headers }),
        ]);
        const [inventoryData, salesData] = await Promise.all([
          readJsonResponse(inventoryResponse),
          readJsonResponse(salesResponse),
        ]);

        if (!inventoryResponse.ok)
          throw new Error(inventoryData.message || "Unable to load inventory.");
        if (!salesResponse.ok)
          throw new Error(salesData.message || "Unable to load sales.");

        setDrugs(Array.isArray(inventoryData) ? inventoryData : []);
        setRecentSales(Array.isArray(salesData) ? salesData : []);
      } catch (requestError) {
        setSaleError(requestError.message);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [auth.user?.role]);

  const availableDrugs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return drugs.filter((drug) => {
      const matchesSearch =
        !query ||
        [drug.name, drug.genericName, drug.brandName, drug.batchNumber].some(
          (value) =>
            String(value || "")
              .toLowerCase()
              .includes(query),
        );
      return matchesSearch && Number(drug.quantity) > 0;
    });
  }, [drugs, search]);

  const total = cart.reduce(
    (sum, item) => sum + Number(item.sellingPrice || 0) * item.quantity,
    0,
  );
  const addToCart = (drug) => {
    setSuccess("");
    setCart((current) => {
      const existing = current.find(
        (item) => item.id === (drug._id || drug.id),
      );
      if (existing) {
        if (existing.quantity >= drug.quantity) return current;
        return current.map((item) =>
          item.id === (drug._id || drug.id)
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [
        ...current,
        {
          ...drug,
          id: drug._id || drug.id,
          quantity: 1,
          priceOverridden: false,
        },
      ];
    });
  };

  const changeQuantity = (drugId, amount) => {
    setCart((current) =>
      current
        .map((item) => {
          if (item.id !== drugId) return item;
          const stock =
            drugs.find((drug) => (drug._id || drug.id) === drugId)?.quantity ||
            0;
          return { ...item, quantity: Math.min(stock, item.quantity + amount) };
        })
        .filter((item) => item.quantity > 0),
    );
  };

  const changeSellingPrice = (drugId, value) => {
    setCart((current) =>
      current.map((item) =>
        item.id === drugId
          ? { ...item, sellingPrice: value, priceOverridden: true }
          : item,
      ),
    );
  };

  const removeFromCart = (drugId) => {
    setCart((current) => current.filter((item) => item.id !== drugId));
  };

  const completeSale = async () => {
    if (cart.length === 0 || processing) return;
    setSaleError("");
    setProcessing(true);
    try {
      const tokenKey =
        auth.user?.role === "admin" ? "admintokn" : "sellertokn";
      const token = localStorage.getItem(tokenKey);
      const inventoryResponse = await fetch(apiUrl("/medicines"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const inventoryData = await readJsonResponse(inventoryResponse);
      if (!inventoryResponse.ok) {
        throw new Error(
          inventoryData.message || "Unable to refresh medicine prices.",
        );
      }
      const latestDrugs = Array.isArray(inventoryData) ? inventoryData : [];
      setDrugs(latestDrugs);
      const saleCart = cart.map((item) => {
        if (item.priceOverridden) return item;
        const latestMedicine = latestDrugs.find(
          (drug) => String(drug._id || drug.id) === String(item.id),
        );
        return latestMedicine
          ? { ...item, sellingPrice: Number(latestMedicine.sellingPrice) }
          : item;
      });
      setCart(saleCart);

      const invalidPrice = saleCart.find((item) => {
        const price = Number(item.sellingPrice);
        return !Number.isFinite(price) || price < 0;
      });
      if (invalidPrice) {
        throw new Error(`Enter a valid selling price for ${invalidPrice.name}.`);
      }

      const salePayload = {
        paymentMethod,
        items: saleCart.map((item) => ({
          medicineId: item.id,
          quantity: item.quantity,
          ...(item.priceOverridden
            ? { sellingPrice: Number(item.sellingPrice) }
            : {}),
        })),
      };
      const signature = JSON.stringify(salePayload);
      let pendingSale;
      try {
        pendingSale = JSON.parse(
          localStorage.getItem("pharmacyPendingSale") || "null",
        );
      } catch (storageError) {
        throw new Error(
          `Unable to read the pending sale key: ${storageError.message}`,
        );
      }
      const hasReusableKey =
        pendingSale?.signature === signature &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          pendingSale.key,
        );
      const idempotencyKey = hasReusableKey
        ? pendingSale.key
        : crypto.randomUUID();
      try {
        localStorage.setItem(
          "pharmacyPendingSale",
          JSON.stringify({ key: idempotencyKey, signature }),
        );
      } catch (storageError) {
        throw new Error(
          `Unable to preserve the sale retry key: ${storageError.message}`,
        );
      }

      const response = await fetch(apiUrl("/sales"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(salePayload),
      });
      const sale = await readJsonResponse(response);

      if (!response.ok) {
        throw new Error(sale.message || "Unable to complete sale.");
      }

      if (!sale || typeof sale.saleId !== "string") {
        throw new Error("The server returned an invalid sale confirmation.");
      }

      setRecentSales((current) => [sale, ...current]);
      setCart([]);
      localStorage.removeItem("pharmacyPendingSale");
      setSuccess(`${sale.saleId} recorded successfully`);
      showToast(
        "success",
        `Sale ${sale.saleId} recorded for ETB ${Number(sale.total).toLocaleString()}.`,
      );

      try {
        const inventoryResponse = await fetch(apiUrl("/medicines"), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const inventoryData = await readJsonResponse(inventoryResponse);
        if (!inventoryResponse.ok) {
          throw new Error(
            inventoryData.message || "Unable to refresh inventory.",
          );
        }
        if (Array.isArray(inventoryData)) setDrugs(inventoryData);
      } catch {
        const message =
          "Sale recorded successfully, but inventory could not be refreshed. Reload the page to see current stock.";
        setSaleError(message);
        showToast("error", message);
      }
    } catch (requestError) {
      setSaleError(requestError.message);
      showToast("error", requestError.message);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6">
        <p className="text-sm font-medium text-green-600">Point of sale</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
          Sell Medicine
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Select medicines and document the sale.
        </p>
      </div>

      {saleError && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {saleError}
        </div>
      )}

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
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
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
                    key={drug._id || drug.id}
                    onClick={() => addToCart(drug)}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 text-left transition hover:border-green-300 hover:bg-green-50/40"
                  >
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-green-50 text-green-600">
                      <PackageSearch size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {drug.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {drug.strength} · {drug.quantity} {drug.unit}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900">
                        ETB {drug.sellingPrice}
                      </p>
                      <Plus size={16} className="ml-auto mt-2 text-green-600" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="py-16 text-center text-sm text-slate-500">
                {search
                  ? "No available medicines match your search."
                  : "No medicines in stock are available for sale."}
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
              <p className="text-xs text-slate-500">
                {cart.length} medicine types
              </p>
            </div>
          </div>

          <div className="max-h-[300px] overflow-y-auto px-5">
            {cart.length > 0 ? (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 border-b border-slate-100 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {item.name}
                    </p>
                    <label className="mt-2 flex items-center gap-1 text-xs font-medium text-slate-500">
                      Selling price
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.sellingPrice}
                        onChange={(event) =>
                          changeSellingPrice(item.id, event.target.value)
                        }
                        aria-label={`Selling price for ${item.name}`}
                        className="h-8 w-24 rounded-md border border-slate-200 px-2 text-sm font-semibold text-slate-900 outline-none focus:border-green-500"
                      />
                      ETB
                    </label>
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
                    <span className="w-8 text-center text-sm font-semibold">
                      {item.quantity}
                    </span>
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
              Payment type
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-green-500"
              >
                <option>Telebirr</option>
                <option>Cash</option>
                <option>Credit</option>
                <option>Mobile Banking</option>
              </select>
            </label>
            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-sm font-medium text-slate-600">Total</span>
              <span className="text-xl font-bold text-slate-900">
                ETB {total.toLocaleString()}
              </span>
            </div>
            {paymentMethod === "Credit" && cart.length > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-600">Balance due</span>
                <span className="font-semibold text-slate-900">
                  ETB {total.toLocaleString()}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={completeSale}
              disabled={
                cart.length === 0 ||
                processing ||
                loading
              }
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-green-600 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <ReceiptText size={18} />
              {processing ? "Processing sale..." : "Complete sale"}
            </button>
            {cart.length > 0 && auth.user?.role === "admin" && (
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
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent sales</h2>
            <p className="mt-1 text-xs text-slate-500">
              Documented medicine sales
            </p>
          </div>
          {auth.user?.role === "admin" && (
            <button
              type="button"
              onClick={() => onNavigate("Sold Drugs")}
              className="shrink-0 text-sm font-semibold text-green-600 hover:text-green-700"
            >
              View all
            </button>
          )}
        </div>
        {recentSales.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {recentSales.slice(0, 8).map((sale) => (
              <div
                key={sale._id || sale.saleId}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {sale.saleId}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {sale.paymentMethod}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {sale.items
                      .map((item) => `${item.name} × ${item.quantity}`)
                      .join(", ")}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="font-bold text-slate-900">
                    ETB {Number(sale.total).toLocaleString()}
                  </p>
                  {Number(sale.balanceDue || 0) > 0 && (
                    <p className="mt-1 text-xs font-medium text-amber-700">
                      Balance due ETB{" "}
                      {Number(sale.balanceDue).toLocaleString()}
                    </p>
                  )}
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
