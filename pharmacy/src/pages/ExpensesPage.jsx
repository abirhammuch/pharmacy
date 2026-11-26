import { useContext, useEffect, useMemo, useState } from "react";
import {
  CircleDollarSign,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  WalletCards,
  X,
  Zap,
  Droplets,
  House,
  Wifi,
  Package,
  Bus,
  Wrench,
  ReceiptText,
} from "lucide-react";
import { AppContext } from "../context/AppContext";

const categories = [
  "Electricity",
  "Water",
  "Rent",
  "Internet",
  "Supplies",
  "Transport",
  "Maintenance",
  "Other",
];

const categoryIcons = {
  Electricity: Zap,
  Water: Droplets,
  Rent: House,
  Internet: Wifi,
  Supplies: Package,
  Transport: Bus,
  Maintenance: Wrench,
  Other: ReceiptText,
};

async function readJsonResponse(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      response.ok
        ? "The server returned an invalid response."
        : `Server error (${response.status}). Restart the backend and try again.`,
    );
  }
}

function ExpensesPage() {
  const { auth } = useContext(AppContext);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [period, setPeriod] = useState("This month");
  const [showForm, setShowForm] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  const getToken = () =>
    localStorage.getItem(
      auth.user?.role === "admin" ? "admintokn" : "sellertokn",
    );

  const loadExpenses = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("http://localhost:5000/api/expenses", {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await readJsonResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Unable to load expenses.");
      }
      setExpenses(Array.isArray(data) ? data : []);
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

  useEffect(() => {
    loadExpenses();
  }, [auth.user?.role]);

  const filteredExpenses = useMemo(() => {
    const query = search.trim().toLowerCase();
    const today = new Date();

    return expenses.filter((expense) => {
      const expenseDate = new Date(expense.date);
      const matchesSearch =
        !query ||
        expense.title?.toLowerCase().includes(query) ||
        expense.vendor?.toLowerCase().includes(query) ||
        expense.note?.toLowerCase().includes(query);
      const matchesCategory =
        category === "All categories" || expense.category === category;

      let matchesPeriod = true;
      if (period === "Today") {
        matchesPeriod = expenseDate.toDateString() === today.toDateString();
      } else if (period === "This month") {
        matchesPeriod =
          expenseDate.getFullYear() === today.getFullYear() &&
          expenseDate.getMonth() === today.getMonth();
      } else if (period === "This year") {
        matchesPeriod = expenseDate.getFullYear() === today.getFullYear();
      }

      return matchesSearch && matchesCategory && matchesPeriod;
    });
  }, [expenses, search, category, period]);

  const total = filteredExpenses.reduce(
    (sum, expense) => sum + Number(expense.amount || 0),
    0,
  );

  const categoryTotals = useMemo(() => {
    const totals = {};
    filteredExpenses.forEach((expense) => {
      totals[expense.category] =
        (totals[expense.category] || 0) + Number(expense.amount || 0);
    });
    return Object.entries(totals).sort((a, b) => b[1] - a[1]);
  }, [filteredExpenses]);

  const saveExpense = async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    setSaving(true);
    const form = new FormData(formElement);

    try {
      const response = await fetch(
        editingExpense
          ? `http://localhost:5000/api/expenses/${editingExpense._id}`
          : "http://localhost:5000/api/expenses",
        {
          method: editingExpense ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify({
            title: String(form.get("title") || "").trim(),
            category: form.get("category"),
            amount: Number(form.get("amount")),
            date: form.get("date"),
            paymentMethod: form.get("paymentMethod"),
            vendor: String(form.get("vendor") || "").trim(),
            note: String(form.get("note") || "").trim(),
          }),
        },
      );
      const data = await readJsonResponse(response);
      if (!response.ok) {
        throw new Error(
          data.message ||
            `Unable to ${editingExpense ? "update" : "add"} expense.`,
        );
      }
      setExpenses((current) =>
        editingExpense
          ? current.map((item) => (item._id === data._id ? data : item))
          : [data, ...current],
      );
      setShowForm(false);
      setEditingExpense(null);
      formElement.reset();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const openAddForm = () => {
    setEditingExpense(null);
    setShowForm(true);
  };

  const openEditForm = (expense) => {
    setEditingExpense(expense);
    setShowForm(true);
  };

  const deleteExpense = async (expense) => {
    setError("");
    setDeletingId(expense._id);
    try {
      const response = await fetch(
        `http://localhost:5000/api/expenses/${expense._id}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      const data = await readJsonResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Unable to delete expense.");
      }
      setExpenses((current) =>
        current.filter((item) => item._id !== expense._id),
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDeletingId("");
    }
  };

  const exportCsv = () => {
    const headers = [
      "Title",
      "Category",
      "Vendor",
      "Amount",
      "Date",
      "Payment Method",
      "Note",
    ];
    const rows = filteredExpenses.map((expense) => [
      expense.title,
      expense.category,
      expense.vendor,
      expense.amount,
      new Date(expense.date).toLocaleDateString(),
      expense.paymentMethod,
      expense.note,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
          .join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "expenses.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-600">
            Financial management
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Expenses
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track pharmacy bills and operating costs.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredExpenses.length === 0}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={18} />
            Export
          </button>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
          >
            <Plus size={18} />
            Add expense
          </button>
        </div>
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
        <Metric
          icon={CircleDollarSign}
          label="Total expenses"
          value={`ETB ${total.toLocaleString()}`}
          note={`${filteredExpenses.length} expense records`}
          tone="green"
        />
        {categoryTotals.slice(0, 3).map(([name, amount]) => {
          const Icon = categoryIcons[name] || ReceiptText;
          return (
            <Metric
              key={name}
              icon={Icon}
              label={name}
              value={`ETB ${amount.toLocaleString()}`}
              note="Filtered category total"
              tone="blue"
            />
          );
        })}
      </div>

      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search expense, vendor, or note..."
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none"
          >
            <option>All categories</option>
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none"
          >
            <option>Today</option>
            <option>This month</option>
            <option>This year</option>
            <option>All time</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Expense</th>
                <th className="px-5 py-3 font-semibold">Category</th>
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold">Payment</th>
                <th className="px-5 py-3 font-semibold">Amount</th>
                <th className="px-5 py-3 font-semibold"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-5 py-16 text-center text-sm text-slate-500">
                    Loading expenses...
                  </td>
                </tr>
              ) : filteredExpenses.length > 0 ? (
                filteredExpenses.map((expense) => {
                  const Icon = categoryIcons[expense.category] || ReceiptText;
                  return (
                    <tr key={expense._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600">
                            <Icon size={17} />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {expense.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {expense.vendor || "No vendor"}{expense.note ? ` · ${expense.note}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {expense.category}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-700">
                        {new Date(expense.date).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-700">
                        {expense.paymentMethod}
                      </td>
                      <td className="px-5 py-4 text-sm font-bold text-slate-900">
                        ETB {Number(expense.amount).toLocaleString()}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(expense)}
                            aria-label={`Edit ${expense.title}`}
                            className="rounded-lg p-2 text-slate-400 hover:bg-green-50 hover:text-green-700"
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteExpense(expense)}
                            disabled={deletingId === expense._id}
                            aria-label={`Delete ${expense.title}`}
                            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="6" className="px-5 py-16 text-center">
                    <WalletCards className="mx-auto text-slate-300" size={28} />
                    <p className="mt-3 text-sm font-semibold text-slate-700">
                      No expense records found
                    </p>
                    <button
                      type="button"
                      onClick={openAddForm}
                      className="mt-2 text-sm font-semibold text-green-600 hover:text-green-700"
                    >
                      Add the first expense
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showForm && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingExpense ? "Edit expense" : "Add expense"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Record a pharmacy operating cost
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingExpense(null);
                }}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                aria-label="Close expense form"
              >
                <X size={19} />
              </button>
            </div>
            <form onSubmit={saveExpense} className="space-y-4 p-5">
              <FormField label="Expense title" name="title" placeholder="e.g. July electric bill" defaultValue={editingExpense?.title || ""} required />
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold text-slate-700">
                  Category
                  <select name="category" required defaultValue={editingExpense?.category || "Electricity"} className="mt-2 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-green-500">
                    {categories.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <FormField label="Amount (ETB)" name="amount" type="number" min="0" step="0.01" placeholder="0.00" defaultValue={editingExpense?.amount ?? ""} required />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Date" name="date" type="date" defaultValue={editingExpense?.date ? new Date(editingExpense.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10)} required />
                <label className="text-sm font-semibold text-slate-700">
                  Payment method
                  <select name="paymentMethod" required defaultValue={editingExpense?.paymentMethod || "Cash"} className="mt-2 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-green-500">
                    <option>Cash</option>
                    <option>Bank Transfer</option>
                    <option>Mobile Money</option>
                    <option>Card</option>
                  </select>
                </label>
              </div>
              <FormField label="Vendor / provider" name="vendor" placeholder="e.g. Ethiopian Electric Utility" defaultValue={editingExpense?.vendor || ""} />
              <label className="block text-sm font-semibold text-slate-700">
                Note
                <textarea name="note" rows="3" defaultValue={editingExpense?.note || ""} placeholder="Optional details..." className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-green-500" />
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => { setShowForm(false); setEditingExpense(null); }} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="h-10 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">
                  {saving
                    ? editingExpense
                      ? "Updating..."
                      : "Saving..."
                    : editingExpense
                      ? "Update expense"
                      : "Save expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Metric({ icon: Icon, label, value, note, tone }) {
  const tones = {
    green: "bg-green-50 text-green-600",
    blue: "bg-blue-50 text-blue-600",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-xl font-bold text-slate-900">{value}</p>
        </div>
        <div className={`grid h-10 w-10 place-items-center rounded-lg ${tones[tone]}`}>
          <Icon size={20} />
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">{note}</p>
    </div>
  );
}

function FormField({ label, name, ...props }) {
  return (
    <label className="block text-sm font-semibold text-slate-700">
      {label}
      <input
        name={name}
        {...props}
        className="mt-2 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
      />
    </label>
  );
}

export default ExpensesPage;
