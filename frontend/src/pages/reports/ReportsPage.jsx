import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw, Download, TrendingUp, ShoppingCart,
  Wallet, Package, AlertTriangle, Boxes,
  IndianRupee, BarChart3
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, PieChart, Pie, Cell,
  BarChart, Bar
} from "recharts";
import "./ReportsPage.css";

const API = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;
const COLORS = ["#4580B8", "#AFA0D6", "#6D62A8", "#55A995", "#D28A35", "#C85C72"];

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const number = (value) =>
  new Intl.NumberFormat("en-IN").format(Number(value || 0));

const monthLabel = (value) => {
  if (!value) return "";
  const [year, month] = value.split("-");
  return new Date(Number(year), Number(month) - 1, 1)
    .toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
};

function MetricCard({ title, value, icon: Icon, tone, subtitle }) {
  return (
    <div className="report-metric-card">
      <div className="report-metric-top">
        <span>{title}</span>
        <div className={`report-metric-icon ${tone}`}>
          <Icon size={20} />
        </div>
      </div>
      <h2>{value}</h2>
      <p>{subtitle}</p>
    </div>
  );
}

function EmptyState({ message = "No data available yet." }) {
  return <div className="report-empty">{message}</div>;
}

export default function ReportsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadReports = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const token = localStorage.getItem("stockAuraToken");
      const response = await fetch(`${API}/reports/overview`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.detail || "Unable to load reports.");
      }

      setData(result);
    } catch (err) {
      setError(err.message || "Something went wrong while loading reports.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportCSV = () => {
    if (!data) return;

    const rows = [
      ["STOCK-AURA BUSINESS REPORT"],
      ["Period", data.period || "Last 12 months"],
      [],
      ["SUMMARY", "VALUE"],
      ...Object.entries(data.summary || {}).map(([key, value]) => [key, value]),
      [],
      ["MONTHLY SALES"],
      ["Month", "Revenue"],
      ...(data.monthly_sales || []).map((item) => [
        item.month, item.revenue
      ]),
      [],
      ["TOP PRODUCTS"],
      ["Product", "SKU", "Quantity Sold", "Revenue"],
      ...(data.top_products || []).map((item) => [
        item.name, item.sku, item.quantity_sold, item.revenue
      ]),
      [],
      ["CATEGORY SALES"],
      ["Category", "Revenue"],
      ...(data.category_sales || []).map((item) => [
        item.category, item.revenue
      ]),
      [],
      ["LOW STOCK PRODUCTS"],
      ["Product", "SKU", "Quantity", "Reorder Level"],
      ...(data.low_stock_products || []).map((item) => [
        item.name, item.sku, item.quantity, item.reorder_level
      ]),
    ];

    const csv = rows.map((row) =>
      row.map((value) =>
        `"${String(value ?? "").replaceAll('"', '""')}"`
      ).join(",")
    ).join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "stock-aura-business-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="reports-loading">
        <RefreshCw className="reports-spinner" size={25} />
        <span>Loading business analytics...</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="reports-error">
        <AlertTriangle size={28} />
        <h3>Reports could not be loaded</h3>
        <p>{error}</p>
        <button onClick={() => loadReports()}>
          <RefreshCw size={16} /> Try Again
        </button>
      </div>
    );
  }

  const summary = data?.summary || {};
  const monthly = (data?.monthly_sales || []).map((item) => ({
    ...item,
    label: monthLabel(item.month),
  }));
  const categories = data?.category_sales || [];
  const products = data?.top_products || [];
  const lowStock = data?.low_stock_products || [];

  return (
    <div className="reports-page">
      <div className="reports-heading">
        <div>
          <span className="module-eyebrow">BUSINESS ANALYTICS</span>
          <h1>Reports & Analytics</h1>
          <p>Understand your business performance using live database data.</p>
          <span className="reports-period">
            <BarChart3 size={14} /> {data?.period || "Last 12 months"}
          </span>
        </div>

        <div className="reports-actions">
          <button
            className="reports-secondary-btn"
            onClick={() => loadReports(true)}
            disabled={refreshing}
          >
            <RefreshCw size={16} className={refreshing ? "reports-spinner" : ""} />
            Refresh
          </button>
          <button className="reports-primary-btn" onClick={exportCSV}>
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      {error && <div className="reports-inline-error">{error}</div>}

      <section className="reports-metrics-grid">
        <MetricCard
          title="Total Revenue"
          value={money(summary.total_revenue)}
          icon={Wallet}
          tone="blue"
          subtitle="Sales in the last 12 months"
        />
        <MetricCard
          title="Total Sales"
          value={number(summary.total_sales)}
          icon={ShoppingCart}
          tone="purple"
          subtitle="Recorded sales transactions"
        />
        <MetricCard
          title="Average Order Value"
          value={money(summary.average_order_value)}
          icon={TrendingUp}
          tone="green"
          subtitle="Average revenue per sale"
        />
        <MetricCard
          title="Received Purchases"
          value={money(summary.received_purchase_value)}
          icon={IndianRupee}
          tone="orange"
          subtitle="Value of received purchases"
        />
        <MetricCard
          title="Stock Cost Value"
          value={money(summary.stock_cost_value)}
          icon={Boxes}
          tone="blue"
          subtitle="Current inventory at cost"
        />
        <MetricCard
          title="Stock Retail Value"
          value={money(summary.stock_retail_value)}
          icon={Package}
          tone="purple"
          subtitle="Current inventory at selling price"
        />
        <MetricCard
          title="Estimated Gross Profit"
          value={money(summary.estimated_gross_profit)}
          icon={TrendingUp}
          tone="green"
          subtitle="Estimated using current product costs"
        />
        <MetricCard
          title="Active Products"
          value={number(summary.active_products)}
          icon={Package}
          tone="orange"
          subtitle="Active catalog products"
        />
      </section>

      <section className="reports-chart-grid">
        <div className="reports-panel reports-revenue-panel">
          <div className="reports-panel-heading">
            <div>
              <span className="module-eyebrow">FINANCIAL PERFORMANCE</span>
              <h3>Monthly Revenue</h3>
              <p>Sales revenue across the last 12 months.</p>
            </div>
          </div>

          <div className="reports-chart-area">
            {monthly.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthly} margin={{ top: 12, right: 12, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="reportRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4580B8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#4580B8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E9EDF5" />
                  <XAxis dataKey="label" tick={{ fill: "#7D899D", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(value) => value >= 100000 ? `${(value / 100000).toFixed(1)}L` : value >= 1000 ? `${(value / 1000).toFixed(0)}k` : value} tick={{ fill: "#7D899D", fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
                  <Tooltip formatter={(value) => money(value)} labelStyle={{ color: "#29364B" }} />
                  <Area type="monotone" dataKey="revenue" stroke="#4580B8" strokeWidth={3} fill="url(#reportRevenueGradient)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : <EmptyState />}
          </div>
        </div>

        <div className="reports-panel">
          <div className="reports-panel-heading">
            <div>
              <span className="module-eyebrow">SALES BREAKDOWN</span>
              <h3>Category Performance</h3>
              <p>Revenue contribution by category.</p>
            </div>
          </div>

          <div className="reports-chart-area reports-pie-area">
            {categories.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categories}
                    dataKey="revenue"
                    nameKey="category"
                    cx="50%"
                    cy="48%"
                    innerRadius={62}
                    outerRadius={98}
                    paddingAngle={3}
                  >
                    {categories.map((item, index) => (
                      <Cell key={item.category} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => money(value)} />
                </PieChart>
              </ResponsiveContainer>
            ) : <EmptyState />}
          </div>

          <div className="reports-category-legend">
            {categories.slice(0, 6).map((item, index) => (
              <div key={item.category}>
                <span>
                  <i style={{ background: COLORS[index % COLORS.length] }} />
                  {item.category}
                </span>
                <strong>{money(item.revenue)}</strong>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="reports-bottom-grid">
        <div className="reports-panel">
          <div className="reports-panel-heading">
            <div>
              <span className="module-eyebrow">PRODUCT ANALYTICS</span>
              <h3>Top Selling Products</h3>
              <p>Ranked by quantity sold.</p>
            </div>
          </div>

          <div className="reports-chart-area reports-products-chart">
            {products.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={products.slice(0, 7)} layout="vertical" margin={{ top: 5, right: 18, left: 8, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E9EDF5" />
                  <XAxis type="number" tick={{ fill: "#7D899D", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={115} tick={{ fill: "#536176", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value, name) => [number(value), name]} />
                  <Bar dataKey="quantity_sold" name="Units sold" fill="#AFA0D6" radius={[0, 6, 6, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState />}
          </div>
        </div>

        <div className="reports-panel reports-stock-panel">
          <div className="reports-panel-heading">
            <div>
              <span className="module-eyebrow">INVENTORY ALERTS</span>
              <h3>Stock Health</h3>
              <p>Products requiring attention.</p>
            </div>
          </div>

          <div className="reports-stock-summary">
            <div>
              <span className="stock-summary-icon warning"><AlertTriangle size={18} /></span>
              <div><strong>{number(summary.low_stock_count)}</strong><span>Low stock</span></div>
            </div>
            <div>
              <span className="stock-summary-icon danger"><Package size={18} /></span>
              <div><strong>{number(summary.out_of_stock_count)}</strong><span>Out of stock</span></div>
            </div>
          </div>

          <div className="reports-stock-list">
            {lowStock.length ? lowStock.slice(0, 8).map((item) => (
              <div className="reports-stock-row" key={item.id}>
                <div className="reports-stock-product">
                  <strong>{item.name}</strong>
                  <span>{item.sku}</span>
                </div>
                <div className="reports-stock-quantity">
                  <strong>{number(item.quantity)}</strong>
                  <span>Reorder: {number(item.reorder_level)}</span>
                </div>
                <span className={`reports-stock-badge ${Number(item.quantity) <= 0 ? "out" : "low"}`}>
                  {Number(item.quantity) <= 0 ? "Out" : "Low"}
                </span>
              </div>
            )) : <EmptyState message="No low-stock products. Inventory looks healthy." />}
          </div>
        </div>
      </section>

      <div className="reports-footnote">
        <AlertTriangle size={15} />
        Gross profit is an estimate based on current product cost prices, not historical cost snapshots.
      </div>
    </div>
  );
}
