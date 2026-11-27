import { useContext, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Plus,
  Search,
  Users,
  ShoppingBag,
  CircleDollarSign,
  X,
  Edit3,
  Trash2,
} from "lucide-react";
import { AppContext } from "../context/AppContext";
import { apiUrl } from "../lib/api";

function CustomersPage() {
  const { auth, showToast } = useContext(AppContext);
  const location = useLocation();
  const isCustomersPage = location.pathname === "/customers";
  const [sales, setSales] = useState([]);
  const [search, setSearch] = useState("");
  const [sellers, setSellers] = useState([]);
  const [showSellerForm, setShowSellerForm] = useState(false);
  const [sellerLoading, setSellerLoading] = useState(false);
  const [sellerError, setSellerError] = useState("");
  const [sellerSuccess, setSellerSuccess] = useState("");
  const [editingSeller, setEditingSeller] = useState(null);
  const [deletingSeller, setDeletingSeller] = useState(null);

  const getAuthHeaders = (json = false) => {
    const token = localStorage.getItem("admintokn");
    return {
      Authorization: `Bearer ${token}`,
      ...(json ? { "Content-Type": "application/json" } : {}),
    };
  };

  useEffect(() => {
    const token =
      auth.user?.role === "admin"
        ? localStorage.getItem("admintokn")
        : localStorage.getItem("sellertokn");

    const loadSales = async () => {
      try {
        const response = await fetch(apiUrl("/sales"), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.message || "Unable to load sales.");
        setSales(Array.isArray(data) ? data : []);
      } catch (error) {
        setSellerError(error.message);
      }
    };

    loadSales();

    if (auth.user?.role !== "admin" || isCustomersPage) return;

    const loadSellers = async () => {
      try {
        const response = await fetch(
          apiUrl("/users/sellers"),
          {
            headers: getAuthHeaders(),
          },
        );
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.message || "Unable to load sellers.");
        setSellers(Array.isArray(data) ? data : []);
      } catch (error) {
        setSellerError(error.message);
      }
    };

    loadSellers();
  }, [auth.user?.role, isCustomersPage]);

  const saveSeller = async (event) => {
    event.preventDefault();
    setSellerError("");
    setSellerSuccess("");
    setSellerLoading(true);

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const sellerToEdit = editingSeller;
    const password = String(form.get("password") || "");
    const role = String(form.get("role") || "seller");
    const payload = {
      name: String(form.get("name") || "").trim(),
      email: String(form.get("email") || "").trim(),
    };
    if (!sellerToEdit || password) {
      payload.password = password;
    }
    if (!sellerToEdit) {
      payload.role = role;
    }

    try {
      const response = await fetch(
        apiUrl(`/users/sellers${
          sellerToEdit ? `/${sellerToEdit._id || sellerToEdit.id}` : ""
        }`),
        {
          method: sellerToEdit ? "PUT" : "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json();

      if (!response.ok)
        throw new Error(
          data.message ||
            (sellerToEdit ? "Unable to update seller." : "Unable to add account."),
        );

      if (sellerToEdit) {
        const sellerId = sellerToEdit._id || sellerToEdit.id;
        setSellers((current) =>
          current.map((seller) =>
            (seller._id || seller.id) === sellerId ? data : seller,
          ),
        );
        setSellerSuccess(`${data.name} was updated successfully.`);
        showToast("success", `${data.name} was updated successfully.`);
        setEditingSeller(null);
      } else {
        setSellers((current) => [data, ...current]);
        const accountType = data.role === "admin" ? "Admin" : "Seller";
        setSellerSuccess("");
        setShowSellerForm(false);
        showToast(
          "success",
          `${accountType} account for ${data.name} added successfully.`,
        );
      }
      formElement.reset();
    } catch (error) {
      setSellerError(error.message);
      showToast("error", error.message);
    } finally {
      setSellerLoading(false);
    }
  };

  const deleteSeller = async () => {
    if (!deletingSeller) return;

    setSellerError("");
    setSellerSuccess("");
    setSellerLoading(true);
    const sellerToDelete = deletingSeller;
    const sellerId = sellerToDelete._id || sellerToDelete.id;

    try {
      const response = await fetch(
        apiUrl(`/users/sellers/${sellerId}`),
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to delete seller.");
      }

      setSellers((current) =>
        current.filter((seller) => (seller._id || seller.id) !== sellerId),
      );
      if (
        editingSeller &&
        (editingSeller._id || editingSeller.id) === sellerId
      ) {
        setEditingSeller(null);
      }
      setSellerSuccess(data.message);
      showToast("success", data.message || "Seller deleted successfully.");
      setDeletingSeller(null);
    } catch (error) {
      setSellerError(error.message);
      showToast("error", error.message);
    } finally {
      setSellerLoading(false);
    }
  };

  const toggleSellerAccess = async (seller) => {
    setSellerError("");
    setSellerSuccess("");
    setSellerLoading(true);
    const sellerId = seller._id || seller.id;
    const active = seller.active === false;

    try {
      const response = await fetch(
        apiUrl(`/users/sellers/${sellerId}/status`),
        {
          method: "PATCH",
          headers: getAuthHeaders(true),
          body: JSON.stringify({ active }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to update seller access.");
      }

      setSellers((current) =>
        current.map((item) =>
          (item._id || item.id) === sellerId ? data : item,
        ),
      );
      setSellerSuccess(
        active
          ? `${seller.name} can sign in and sell again.`
          : `${seller.name} is temporarily restricted from signing in and selling.`,
      );
      showToast(
        "success",
        active
          ? `${seller.name} access restored.`
          : `${seller.name} access restricted.`,
      );
    } catch (error) {
      setSellerError(error.message);
      showToast("error", error.message);
    } finally {
      setSellerLoading(false);
    }
  };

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
        soldBy: "",
        medicines: 0,
      };
      customer.salesCount += 1;
      customer.totalSpent += Number(sale.total || 0);
      customer.medicines += (sale.items || []).reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0,
      );
      if (
        !customer.lastPurchase ||
        new Date(sale.date) > new Date(customer.lastPurchase)
      ) {
        customer.lastPurchase = sale.date;
        customer.soldBy = sale.soldBy?.name || "Unknown seller";
      }
      customerMap.set(key, customer);
    });

    return [...customerMap.values()]
      .filter((customer) =>
        customer.name.toLowerCase().includes(search.trim().toLowerCase()),
      )
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }, [sales, search]);

  const totalSpent = customers.reduce(
    (sum, customer) => sum + customer.totalSpent,
    0,
  );
  const totalSales = customers.reduce(
    (sum, customer) => sum + customer.salesCount,
    0,
  );

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-600">
            {isCustomersPage ? "Customer records" : "Seller management"}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            {isCustomersPage ? "Customers" : "Seller Management"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isCustomersPage
              ? "View customer purchases and the seller responsible for each sale."
              : "Manage pharmacy administrator and seller accounts."}
          </p>
        </div>
        {auth.user?.role === "admin" && !isCustomersPage && (
          <button
            type="button"
            onClick={() => {
              setEditingSeller(null);
              setShowSellerForm(true);
              setSellerError("");
              setSellerSuccess("");
            }}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
          >
            <Plus size={18} />
            Add account
          </button>
        )}
      </div>

      {sellerSuccess && !showSellerForm && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          {sellerSuccess}
        </div>
      )}
      {sellerError && !showSellerForm && !deletingSeller && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {sellerError}
        </div>
      )}
      {!isCustomersPage && (showSellerForm || editingSeller) && (
        <section className="mb-5 rounded-xl border border-green-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">
                {editingSeller
                  ? "Edit seller account"
                  : "Add new pharmacy account"}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {editingSeller
                  ? "Update the seller's name, username, or password."
                  : "Create a seller or administrator account."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingSeller(null);
                setShowSellerForm(false);
                setSellerError("");
                setSellerSuccess("");
              }}
              className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close seller form"
            >
              <X size={18} />
            </button>
          </div>

          {sellerError && !deletingSeller && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {sellerError}
            </div>
          )}
          {sellerSuccess && (
            <div
              role="status"
              className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
            >
              {sellerSuccess}
            </div>
          )}

          <form
            key={editingSeller ? `edit-${editingSeller._id || editingSeller.id}` : "add"}
            onSubmit={saveSeller}
            className="grid gap-4 md:grid-cols-3"
          >
            <label className="text-sm font-medium text-slate-700">
              Full name
              <input
                name="name"
                required
                placeholder="Seller name"
                defaultValue={editingSeller?.name || ""}
                className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-green-500"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Username / email
              <input
                name="email"
                type="email"
                required
                placeholder="seller@pharmacy.com"
                defaultValue={editingSeller?.email || ""}
                className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-green-500"
              />
            </label>
            {!editingSeller && (
              <label className="text-sm font-medium text-slate-700">
                Account role
                <select
                  name="role"
                  defaultValue="seller"
                  className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-green-500"
                >
                  <option value="seller">Seller</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
            )}
            <label className="text-sm font-medium text-slate-700">
              {editingSeller ? "New password (optional)" : "Password"}
              <input
                name="password"
                type="password"
                minLength={6}
                required={!editingSeller}
                autoComplete="new-password"
                placeholder={
                  editingSeller
                    ? "Leave blank to keep current password"
                    : "At least 6 characters"
                }
                className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-green-500"
              />
            </label>
            <div className="md:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={sellerLoading}
                className="h-10 rounded-lg bg-green-600 px-5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
              >
                {sellerLoading
                  ? "Saving..."
                  : editingSeller
                    ? "Update Seller"
                    : "Create account"}
              </button>
            </div>
          </form>
        </section>
      )}

      {auth.user?.role === "admin" && !isCustomersPage && (
        <section className="mb-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-bold text-slate-900">Accounts</h2>
            <p className="mt-1 text-xs text-slate-500">
              Administrator and seller accounts for this pharmacy.
            </p>
          </div>
          {sellers.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {sellers.map((seller) => (
                <div
                  key={seller._id || seller.id}
                  className="flex items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`grid h-9 w-9 place-items-center rounded-full text-sm font-bold ${
                        seller.role === "admin"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-green-50 text-green-700"
                      }`}
                    >
                      {seller.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {seller.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {seller.email} ·{" "}
                        {seller.role === "admin" ? "Admin" : "Seller"}
                      </p>
                    </div>
                  </div>
                  {seller.role === "seller" && (
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          seller.active === false
                            ? "bg-amber-50 text-amber-800"
                            : "bg-green-50 text-green-700"
                        }`}
                      >
                        {seller.active === false ? "Restricted" : "Active"}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSellerAccess(seller)}
                        disabled={sellerLoading}
                        className={`rounded-lg px-2.5 py-2 text-xs font-semibold disabled:opacity-50 ${
                          seller.active === false
                            ? "text-green-700 hover:bg-green-50"
                            : "text-amber-700 hover:bg-amber-50"
                        }`}
                        aria-label={
                          seller.active === false
                            ? `Restore access for ${seller.name}`
                            : `Temporarily restrict ${seller.name}`
                        }
                      >
                        {seller.active === false ? "Restore access" : "Restrict"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSeller(seller);
                          setShowSellerForm(true);
                          setSellerError("");
                          setSellerSuccess("");
                        }}
                        disabled={sellerLoading}
                        className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-green-50 hover:text-green-700 disabled:opacity-50"
                        aria-label={`Edit ${seller.name}`}
                      >
                        <Edit3 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeletingSeller(seller);
                          setSellerError("");
                          setSellerSuccess("");
                        }}
                        disabled={sellerLoading}
                        className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        aria-label={`Delete ${seller.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-8 text-center text-sm text-slate-500">
              No accounts yet.
            </div>
          )}
        </section>
      )}

      {isCustomersPage && (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-3">
            <SummaryCard
              icon={Users}
              label="Customers"
              value={customers.length.toLocaleString()}
            />
            <SummaryCard
              icon={ShoppingBag}
              label="Recorded sales"
              value={totalSales.toLocaleString()}
            />
            <SummaryCard
              icon={CircleDollarSign}
              label="Total purchases"
              value={`ETB ${totalSpent.toLocaleString()}`}
            />
          </div>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-bold text-slate-900">Customer list</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Customers are collected from completed sales.
                </p>
              </div>
              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={17}
                />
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
                      <th className="px-5 py-3">Sold by</th>
                      <th className="px-5 py-3">Last purchase</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((customer) => (
                      <tr
                        key={customer.name}
                        className="text-sm text-slate-700"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="grid h-9 w-9 place-items-center rounded-full bg-green-50 text-sm font-bold text-green-700">
                              {customer.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="font-semibold text-slate-900">
                              {customer.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-4">{customer.salesCount}</td>
                        <td className="px-5 py-4">{customer.medicines}</td>
                        <td className="px-5 py-4 font-medium">
                          ETB {customer.totalSpent.toLocaleString()}
                        </td>
                        <td className="px-5 py-4">
                          <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
                            {customer.soldBy || "Unknown seller"}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {customer.lastPurchase
                            ? new Date(
                                customer.lastPurchase,
                              ).toLocaleDateString()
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
        </>
      )}

      {deletingSeller && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-seller-title"
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
          >
            <h2
              id="delete-seller-title"
              className="text-lg font-bold text-slate-900"
            >
              Delete seller account?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              This will remove sign-in access for {deletingSeller.name}. Their
              existing sales and expense records will be preserved.
            </p>
            {sellerError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {sellerError}
              </div>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setDeletingSeller(null);
                  setSellerError("");
                }}
                disabled={sellerLoading}
                className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteSeller}
                disabled={sellerLoading}
                className="h-10 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {sellerLoading ? "Deleting..." : "Delete seller"}
              </button>
            </div>
          </section>
        </div>
      )}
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
