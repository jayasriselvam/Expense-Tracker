// ==========================================================
// Expense Tracker
// Plain JavaScript + Bootstrap + Chart.js, data in localStorage
// ==========================================================

const STORAGE_KEY = "expenses";
const BUDGET_KEY = "monthlyBudget";
const THEME_KEY = "theme";

const CATEGORIES = {
  Food:          { icon: "bi-egg-fried",      color: "#f97316" },
  Transport:     { icon: "bi-bus-front",      color: "#3b82f6" },
  Shopping:      { icon: "bi-bag",            color: "#ec4899" },
  Bills:         { icon: "bi-lightning",      color: "#eab308" },
  Entertainment: { icon: "bi-film",           color: "#8b5cf6" },
  Health:        { icon: "bi-heart-pulse",    color: "#ef4444" },
  Education:     { icon: "bi-book",           color: "#14b8a6" },
  Other:         { icon: "bi-three-dots",     color: "#6b7280" },
};

// Indian Rupee formatting, e.g. ₹1,25,000
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

// ---------- App state ----------

const state = {
  expenses: [],
  budget: 0,
  viewMonth: monthKey(new Date()), // "YYYY-MM"
  editingId: null,
  lastDeleted: null,
};

let categoryChart = null;
let trendChart = null;
let toast = null;

// ---------- Element references ----------

const $ = (id) => document.getElementById(id);
const els = {
  form: $("expenseForm"),
  formTitle: $("formTitle"),
  title: $("title"),
  amount: $("amount"),
  date: $("date"),
  category: $("category"),
  submitBtn: $("submitBtn"),
  cancelEdit: $("cancelEdit"),
  list: $("expenseList"),
  emptyList: $("emptyList"),
  listTotal: $("listTotal"),
  search: $("searchInput"),
  filterCategory: $("filterCategory"),
  sortBy: $("sortBy"),
  monthLabel: $("monthLabel"),
  prevMonth: $("prevMonth"),
  nextMonth: $("nextMonth"),
  totalSpent: $("totalSpent"),
  txCount: $("txCount"),
  topCategory: $("topCategory"),
  dailyAvg: $("dailyAvg"),
  budgetForm: $("budgetForm"),
  budgetInput: $("budgetInput"),
  budgetText: $("budgetText"),
  budgetBar: $("budgetBar"),
  categoryEmpty: $("categoryEmpty"),
  exportBtn: $("exportBtn"),
  sampleBtn: $("sampleBtn"),
  themeToggle: $("themeToggle"),
  toast: $("toast"),
  toastText: $("toastText"),
  undoBtn: $("undoBtn"),
};

// ---------- Date helpers ----------

// Date -> "YYYY-MM-DD" in local time (toISOString would use UTC and can shift the day)
function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function monthKey(date) {
  return toDateString(date).slice(0, 7);
}

// "2026-11" -> Date for the 1st of that month
function monthStart(key) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1);
}

function shiftMonth(key, delta) {
  const d = monthStart(key);
  d.setMonth(d.getMonth() + delta);
  return monthKey(d);
}

function daysInMonth(key) {
  const d = monthStart(key);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

function formatMonth(key, style = "long") {
  return monthStart(key).toLocaleDateString("en-IN", { month: style, year: "numeric" });
}

function formatDay(dateString) {
  return new Date(`${dateString}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric", month: "short",
  });
}

// ---------- Storage (wrapped in try/catch so the app works even if storage is blocked) ----------

function load(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore - data just won't persist
  }
}

function saveExpenses() {
  save(STORAGE_KEY, state.expenses);
}

// ---------- Data helpers ----------

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function expensesForMonth(key) {
  return state.expenses.filter((e) => e.date.startsWith(key));
}

function sum(list) {
  return list.reduce((total, e) => total + e.amount, 0);
}

function totalsByCategory(list) {
  return list.reduce((totals, e) => {
    totals[e.category] = (totals[e.category] || 0) + e.amount;
    return totals;
  }, {});
}

// ---------- Rendering ----------

function renderSummary() {
  const monthExpenses = expensesForMonth(state.viewMonth);
  const total = sum(monthExpenses);
  const byCategory = totalsByCategory(monthExpenses);
  const top = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];

  // For the current month, average over days so far; for past months, all days
  const isCurrentMonth = state.viewMonth === monthKey(new Date());
  const days = isCurrentMonth ? new Date().getDate() : daysInMonth(state.viewMonth);

  els.monthLabel.textContent = formatMonth(state.viewMonth);
  els.totalSpent.textContent = money.format(total);
  els.txCount.textContent = monthExpenses.length;
  els.topCategory.textContent = top ? top[0] : "—";
  els.dailyAvg.textContent = money.format(total / days);

  // Don't allow browsing into future months
  els.nextMonth.disabled = isCurrentMonth;

  renderBudget(total);
}

function renderBudget(total) {
  if (!state.budget) {
    els.budgetText.textContent = "No budget set";
    els.budgetBar.style.width = "0%";
    return;
  }

  const percent = (total / state.budget) * 100;
  const left = state.budget - total;

  els.budgetText.textContent = left >= 0
    ? `${money.format(total)} of ${money.format(state.budget)} · ${money.format(left)} left`
    : `${money.format(total)} of ${money.format(state.budget)} · over by ${money.format(-left)}`;

  els.budgetBar.style.width = `${Math.min(percent, 100)}%`;
  els.budgetBar.className = "progress-bar " +
    (percent >= 100 ? "bg-danger" : percent >= 80 ? "bg-warning" : "bg-success");
}

function getVisibleExpenses() {
  const query = els.search.value.trim().toLowerCase();
  const category = els.filterCategory.value;
  const [field, direction] = els.sortBy.value.split("-");

  return expensesForMonth(state.viewMonth)
    .filter((e) => category === "all" || e.category === category)
    .filter((e) => e.title.toLowerCase().includes(query))
    .sort((a, b) => {
      const diff = field === "amount"
        ? a.amount - b.amount
        : a.date.localeCompare(b.date) || a.createdAt - b.createdAt;
      return direction === "asc" ? diff : -diff;
    });
}

function renderList() {
  const visible = getVisibleExpenses();
  els.list.innerHTML = "";

  visible.forEach((e) => {
    const cat = CATEGORIES[e.category] || CATEGORIES.Other;
    const li = document.createElement("li");
    li.className = "list-group-item expense-item d-flex align-items-center gap-3";
    if (e.id === state.editingId) li.classList.add("expense-editing");

    li.innerHTML = `
      <span class="category-icon" style="background:${cat.color}"><i class="bi ${cat.icon}"></i></span>
      <div class="flex-grow-1 min-w-0">
        <div class="fw-semibold text-truncate expense-title"></div>
        <div class="small text-body-secondary">${e.category} · ${formatDay(e.date)}</div>
      </div>
      <div class="fw-bold text-nowrap">${money.format(e.amount)}</div>
      <div class="expense-actions d-flex">
        <button class="btn btn-sm btn-link text-body" data-action="edit" aria-label="Edit">
          <i class="bi bi-pencil"></i>
        </button>
        <button class="btn btn-sm btn-link text-danger" data-action="delete" aria-label="Delete">
          <i class="bi bi-trash"></i>
        </button>
      </div>`;

    // Set the user's text with textContent so it can never be run as HTML
    li.querySelector(".expense-title").textContent = e.title;
    li.querySelector('[data-action="edit"]').addEventListener("click", () => startEdit(e.id));
    li.querySelector('[data-action="delete"]').addEventListener("click", () => deleteExpense(e.id));
    els.list.appendChild(li);
  });

  els.emptyList.classList.toggle("d-none", visible.length > 0);
  els.listTotal.textContent = visible.length ? `Total shown: ${money.format(sum(visible))}` : "";
}

// ---------- Charts ----------

function chartTextColor() {
  return getComputedStyle(document.body).getPropertyValue("--bs-body-color").trim();
}

function renderCharts() {
  // If Chart.js failed to load (e.g. offline), the rest of the app still works
  if (typeof Chart === "undefined") return;

  Chart.defaults.color = chartTextColor();
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;

  // Doughnut: this month by category
  const byCategory = totalsByCategory(expensesForMonth(state.viewMonth));
  const labels = Object.keys(byCategory);
  els.categoryEmpty.classList.toggle("d-none", labels.length > 0);

  const doughnutData = {
    labels,
    datasets: [{
      data: labels.map((l) => byCategory[l]),
      backgroundColor: labels.map((l) => (CATEGORIES[l] || CATEGORIES.Other).color),
      borderWidth: 0,
    }],
  };

  if (categoryChart) {
    categoryChart.data = doughnutData;
    categoryChart.update();
  } else {
    categoryChart = new Chart($("categoryChart"), {
      type: "doughnut",
      data: doughnutData,
      options: {
        maintainAspectRatio: false,
        cutout: "65%",
        plugins: {
          legend: { position: "right" },
          tooltip: { callbacks: { label: (ctx) => ` ${ctx.label}: ${money.format(ctx.raw)}` } },
        },
      },
    });
  }

  // Bar: last 6 months ending at the viewed month
  const months = [];
  for (let i = 5; i >= 0; i--) months.push(shiftMonth(state.viewMonth, -i));

  const barData = {
    labels: months.map((m) => formatMonth(m, "short")),
    datasets: [{
      label: "Spent",
      data: months.map((m) => sum(expensesForMonth(m))),
      backgroundColor: months.map((m) => (m === state.viewMonth ? "#198754" : "rgba(25, 135, 84, 0.35)")),
      borderRadius: 6,
    }],
  };

  if (trendChart) {
    trendChart.data = barData;
    trendChart.update();
  } else {
    trendChart = new Chart($("trendChart"), {
      type: "bar",
      data: barData,
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => ` ${money.format(ctx.raw)}` } },
        },
        scales: {
          y: { beginAtZero: true, ticks: { callback: (v) => "₹" + v.toLocaleString("en-IN") } },
          x: { grid: { display: false } },
        },
      },
    });
  }
}

function renderAll() {
  renderSummary();
  renderList();
  renderCharts();
}

// ---------- Add / edit / delete ----------

function resetForm() {
  els.form.reset();
  els.form.classList.remove("was-validated");
  els.date.value = toDateString(new Date());
  els.category.value = "Food";
  state.editingId = null;
  els.formTitle.textContent = "Add expense";
  els.submitBtn.innerHTML = '<i class="bi bi-plus-lg"></i> Add expense';
  els.cancelEdit.classList.add("d-none");
}

function handleSubmit(event) {
  event.preventDefault();

  const title = els.title.value.trim();
  const amount = parseFloat(els.amount.value);
  const date = els.date.value;
  const category = els.category.value;

  els.title.value = title; // so a title of only spaces counts as empty
  if (!els.form.checkValidity() || !title || !(amount > 0)) {
    els.form.classList.add("was-validated");
    return;
  }

  if (state.editingId) {
    const expense = state.expenses.find((e) => e.id === state.editingId);
    Object.assign(expense, { title, amount, date, category });
    showToast("Expense updated");
  } else {
    state.expenses.push({ id: newId(), title, amount, date, category, createdAt: Date.now() });
    showToast("Expense added");
  }

  saveExpenses();
  state.viewMonth = date.slice(0, 7); // jump to the month of the saved expense
  resetForm();
  renderAll();
}

function startEdit(id) {
  const expense = state.expenses.find((e) => e.id === id);
  if (!expense) return;

  state.editingId = id;
  els.title.value = expense.title;
  els.amount.value = expense.amount;
  els.date.value = expense.date;
  els.category.value = expense.category;
  els.formTitle.textContent = "Edit expense";
  els.submitBtn.innerHTML = '<i class="bi bi-check-lg"></i> Save changes';
  els.cancelEdit.classList.remove("d-none");
  els.form.scrollIntoView({ behavior: "smooth", block: "center" });
  els.title.focus();
  renderList();
}

function deleteExpense(id) {
  const index = state.expenses.findIndex((e) => e.id === id);
  if (index === -1) return;

  state.lastDeleted = state.expenses[index];
  state.expenses.splice(index, 1);
  if (state.editingId === id) resetForm();

  saveExpenses();
  renderAll();
  showToast("Expense deleted", true);
}

function undoDelete() {
  if (!state.lastDeleted) return;
  state.expenses.push(state.lastDeleted);
  state.lastDeleted = null;
  saveExpenses();
  renderAll();
  showToast("Expense restored");
}

// ---------- Toast ----------

function showToast(text, withUndo = false) {
  els.toastText.textContent = text;
  els.undoBtn.classList.toggle("d-none", !withUndo);
  if (toast) toast.show();
}

// ---------- Budget ----------

function handleBudget(event) {
  event.preventDefault();
  const value = parseFloat(els.budgetInput.value);
  state.budget = value > 0 ? value : 0;
  save(BUDGET_KEY, state.budget);
  els.budgetInput.value = "";
  els.budgetInput.placeholder = state.budget ? money.format(state.budget) : "Set budget";
  renderSummary();
  showToast(state.budget ? "Budget saved" : "Budget removed");
}

// ---------- Export to CSV ----------

function csvCell(value) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function exportCsv() {
  if (state.expenses.length === 0) {
    showToast("Nothing to export yet");
    return;
  }

  const rows = [["Date", "Description", "Category", "Amount (INR)"]];
  [...state.expenses]
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((e) => rows.push([e.date, e.title, e.category, e.amount.toFixed(2)]));

  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `expenses-${toDateString(new Date())}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

// ---------- Sample data (handy for demos and screenshots) ----------

function loadSampleData() {
  if (state.expenses.length && !confirm("Add sample expenses to your existing data?")) return;

  const samples = [
    ["Groceries", "Food", 1450], ["Metro card recharge", "Transport", 500],
    ["Electricity bill", "Bills", 1820], ["Movie tickets", "Entertainment", 640],
    ["New shoes", "Shopping", 2499], ["Pharmacy", "Health", 380],
    ["Online course", "Education", 1299], ["Dinner out", "Food", 920],
    ["Mobile recharge", "Bills", 299], ["Cab to airport", "Transport", 750],
    ["Coffee", "Food", 180], ["Gift", "Other", 1000],
  ];

  const today = new Date();
  for (let monthsAgo = 0; monthsAgo < 4; monthsAgo++) {
    samples.forEach(([title, category, amount], i) => {
      const d = new Date(today.getFullYear(), today.getMonth() - monthsAgo, 1 + ((i * 3) % 27));
      if (d > today) return; // skip future dates in the current month
      const variation = 0.75 + Math.random() * 0.5; // make each month a bit different
      state.expenses.push({
        id: newId(),
        title,
        category,
        amount: Math.round(amount * variation),
        date: toDateString(d),
        createdAt: Date.now() + i,
      });
    });
  }

  saveExpenses();
  state.viewMonth = monthKey(today);
  renderAll();
  showToast("Sample data loaded");
}

// ---------- Theme ----------

function applyTheme(theme) {
  document.documentElement.setAttribute("data-bs-theme", theme);
  els.themeToggle.innerHTML = theme === "dark"
    ? '<i class="bi bi-sun"></i>'
    : '<i class="bi bi-moon-stars"></i>';

  // Charts need their text colour updated for the new theme
  if (categoryChart) { categoryChart.destroy(); categoryChart = null; }
  if (trendChart) { trendChart.destroy(); trendChart = null; }
  renderCharts();
}

function toggleTheme() {
  const next = document.documentElement.getAttribute("data-bs-theme") === "dark" ? "light" : "dark";
  save(THEME_KEY, next);
  applyTheme(next);
}

// ---------- Setup ----------

function fillCategoryOptions() {
  Object.keys(CATEGORIES).forEach((name) => {
    els.category.add(new Option(name, name));
    els.filterCategory.add(new Option(name, name));
  });
}

function init() {
  state.expenses = load(STORAGE_KEY, []);
  state.budget = load(BUDGET_KEY, 0);
  if (state.budget) els.budgetInput.placeholder = money.format(state.budget);

  if (window.bootstrap) toast = new bootstrap.Toast(els.toast, { delay: 4000 });

  fillCategoryOptions();
  els.date.max = toDateString(new Date());
  resetForm();

  // Events
  els.form.addEventListener("submit", handleSubmit);
  els.cancelEdit.addEventListener("click", () => { resetForm(); renderList(); });
  els.search.addEventListener("input", renderList);
  els.filterCategory.addEventListener("change", renderList);
  els.sortBy.addEventListener("change", renderList);
  els.prevMonth.addEventListener("click", () => { state.viewMonth = shiftMonth(state.viewMonth, -1); renderAll(); });
  els.nextMonth.addEventListener("click", () => { state.viewMonth = shiftMonth(state.viewMonth, 1); renderAll(); });
  els.budgetForm.addEventListener("submit", handleBudget);
  els.exportBtn.addEventListener("click", exportCsv);
  els.sampleBtn.addEventListener("click", loadSampleData);
  els.themeToggle.addEventListener("click", toggleTheme);
  els.undoBtn.addEventListener("click", undoDelete);

  renderSummary();
  renderList();
  applyTheme(load(THEME_KEY, "light")); // also draws the charts
}

init();