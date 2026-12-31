import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, BarChart, Bar, PieChart, Pie,
  Cell, Legend,
} from "recharts";
import {
  Store, IndianRupee, ShoppingBag, Package, Boxes,
  AlertTriangle, TrendingUp, Tags, RefreshCw, ArrowUpRight,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const API = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;

const C = {
  blue: "#4580B8", dark: "#315F91", lavender: "#AFA0D6",
  light: "#EEEAF8", accent: "#6D62A8", text: "#29364B",
  muted: "#7D899D", green: "#16866A", orange: "#D28A35",
  red: "#C85C72",
};

const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN", {
  maximumFractionDigits: 0,
})}`;

const card = {
  background: "#fff", border: "1px solid #E5EAF2",
  borderRadius: 15, padding: 19,
  boxShadow: "0 4px 18px #29364B08", minWidth: 0,
};

function Metric({ title, value, icon: Icon, color, note, currency = false }) {
  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ color: C.muted, fontSize: 12, fontWeight: 650 }}>{title}</span>
        <span style={{
          width: 39, height: 39, borderRadius: 11,
          display: "grid", placeItems: "center",
          color, background: `${color}18`,
        }}><Icon size={19} /></span>
      </div>
      <div style={{ color: C.text, fontSize: 25, fontWeight: 800, marginTop: 13 }}>
        {currency ? money(value) : Number(value || 0).toLocaleString("en-IN")}
      </div>
      <div style={{ color: C.muted, fontSize: 11, marginTop: 5 }}>{note}</div>
    </div>
  );
}

function Panel({ title, subtitle, children }) {
  return (
    <section style={card}>
      <h3 style={{ color: C.text, fontSize: 15, margin: 0 }}>{title}</h3>
      <p style={{ color: C.muted, fontSize: 11, margin: "6px 0 15px" }}>{subtitle}</p>
      {children}
    </section>
  );
}

export default function ShopAdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("stockAuraToken");
      const response = await fetch(`${API}/reports/overview`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "Unable to load shop analytics.");
      }
      setData(result);
    } catch (e) {
      setError(e.message || "Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadReports(); }, [loadReports]);

  const summary = data?.summary || {};
  const monthly = data?.monthly_sales || [];
  const products = data?.top_products || [];
  const categories = data?.category_sales || [];
  const lowStock = data?.low_stock_products || [];
  const chartColors = [C.blue, C.lavender, C.green, C.orange, C.accent, "#65A7A0"];

  return (
    <main style={{
      padding: "clamp(16px, 2vw, 30px)", color: C.text,
      background: "linear-gradient(135deg,#F4F6FB,#F1EFF9 55%,#F7F8FC)",
      minHeight: "100%", boxSizing: "border-box",
    }}>
      <style>{`
        .shop-metric { transition:transform .25s,box-shadow .25s; }
        .shop-metric:hover { transform:translateY(-5px);box-shadow:0 13px 28px #315F9120!important; }
        .shop-link:hover { transform:translateY(-3px);box-shadow:0 10px 22px #315F9118!important; }
        .shop-link { transition:transform .2s,box-shadow .2s; }
        .shop-row:hover { background:#F7F8FC; }
        @media(max-width:800px) {
          .shop-charts { grid-template-columns:1fr!important; }
        }
      `}</style>

      <div style={{
        background: "linear-gradient(115deg,#315F91,#4580B8 65%,#AFA0D6)",
        borderRadius: 17, padding: "25px 27px", color: "#fff",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        gap: 18, flexWrap: "wrap", marginBottom: 23,
      }}>
        <div>
          <div style={{ fontSize: 10, letterSpacing: 2, opacity: .85, fontWeight: 750 }}>
            SHOP ADMIN WORKSPACE
          </div>
          <h1 style={{ margin: "9px 0 6px", fontSize: 25 }}>
            Welcome, {user?.full_name?.split(" ")[0] || "Admin"}!
          </h1>
          <p style={{ margin: 0, fontSize: 12, opacity: .9 }}>
            Your shop's performance, inventory and business analytics.
          </p>
        </div>
        <button onClick={loadReports} disabled={loading} style={{
          display: "flex", alignItems: "center", gap: 8,
          border: "1px solid #FFFFFF55", background: "#FFFFFF20",
          color: "#fff", borderRadius: 10, padding: "11px 15px",
          cursor: "pointer", fontWeight: 700,
        }}>
          <RefreshCw size={15} /> {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div style={{
          background: "#FCECEF", color: C.red, borderRadius: 10,
          padding: 14, marginBottom: 18, fontSize: 13,
        }}>{error}</div>
      )}

      {loading && !data ? (
        <div style={{ ...card, padding: 55, textAlign: "center", color: C.muted }}>
          Loading your shop's live database analytics...
        </div>
      ) : data && (
        <>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(185px,1fr))",
            gap: 14, marginBottom: 19,
          }}>
            <div className="shop-metric">
              <Metric title="Total Revenue" value={summary.total_revenue}
                icon={IndianRupee} color={C.green}
                note="Sales in the last 12 months" currency />
            </div>
            <div className="shop-metric">
              <Metric title="Total Sales" value={summary.total_sales}
                icon={ShoppingBag} color={C.blue}
                note="Recorded sales in the last 12 months" />
            </div>
            <div className="shop-metric">
              <Metric title="Average Order Value" value={summary.average_order_value}
                icon={TrendingUp} color={C.accent}
                note="Average sales amount" currency />
            </div>
            <div className="shop-metric">
              <Metric title="Received Purchases" value={summary.received_purchase_value}
                icon={Store} color={C.lavender}
                note="Value of received purchases" currency />
            </div>
            <div className="shop-metric">
              <Metric title="Active Products" value={summary.active_products}
                icon={Package} color={C.blue}
                note="Products currently active" />
            </div>
            <div className="shop-metric">
              <Metric title="Stock Cost Value" value={summary.stock_cost_value}
                icon={Boxes} color={C.green}
                note="Current inventory cost valuation" currency />
            </div>
            <div className="shop-metric">
              <Metric title="Low Stock" value={summary.low_stock_count}
                icon={AlertTriangle} color={C.orange}
                note="Products at or below reorder level" />
            </div>
            <div className="shop-metric">
              <Metric title="Out of Stock" value={summary.out_of_stock_count}
                icon={AlertTriangle} color={C.red}
                note="Products with zero stock" />
            </div>
          </div>

          <div className="shop-charts" style={{
            display: "grid", gridTemplateColumns: "minmax(0,1.5fr) minmax(280px,.9fr)",
            gap: 17, marginBottom: 18,
          }}>
            <Panel title="Monthly Revenue" subtitle="Sales revenue over the last 12 months">
              {monthly.length ? (
                <div style={{ height: 300 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={monthly} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="shopRevenueFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={C.blue} stopOpacity={.32} />
                          <stop offset="95%" stopColor={C.blue} stopOpacity={.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#E9EDF4" />
                      <XAxis dataKey="month" tick={{ fill: C.muted, fontSize: 10 }}
                        axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: C.muted, fontSize: 10 }}
                        axisLine={false} tickLine={false}
                        tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                      <Tooltip formatter={(v) => [money(v), "Revenue"]} />
                      <Area type="monotone" dataKey="revenue" stroke={C.blue}
                        strokeWidth={3} fill="url(#shopRevenueFill)"
                        activeDot={{ r: 6 }} isAnimationActive animationDuration={1300} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : <p style={{ color: C.muted, fontSize: 13 }}>No monthly sales data available yet.</p>}
            </Panel>

            <Panel title="Category-wise Sales" subtitle="Revenue grouped by product category">
              {categories.length ? (
                <div style={{ height: 300 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={categories} dataKey="revenue" nameKey="category"
                        cx="50%" cy="45%" innerRadius={55} outerRadius={92}
                        paddingAngle={4}>
                        {categories.map((item, i) => (
                          <Cell key={item.category} fill={chartColors[i % chartColors.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => money(v)} />
                      <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: 10 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : <p style={{ color: C.muted, fontSize: 13 }}>Category sales will appear after sales are recorded.</p>}
            </Panel>
          </div>

          <div className="shop-charts" style={{
            display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)",
            gap: 17, marginBottom: 18,
          }}>
            <Panel title="Top Selling Products" subtitle="Ranked by quantity sold">
              {products.length ? (
                <div style={{ height: 300 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={products} layout="vertical"
                      margin={{ top: 5, right: 15, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="#E9EDF4" />
                      <XAxis type="number" allowDecimals={false}
                        tick={{ fill: C.muted, fontSize: 10 }} />
                      <YAxis type="category" dataKey="name" width={105}
                        tick={{ fill: C.text, fontSize: 10 }} />
                      <Tooltip formatter={(v) => [`${v} units`, "Quantity sold"]} />
                      <Bar dataKey="quantity_sold" name="Units sold"
                        radius={[0, 7, 7, 0]} barSize={19}>
                        {products.map((item, i) => (
                          <Cell key={item.product_id} fill={chartColors[i % chartColors.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <p style={{ color: C.muted, fontSize: 13 }}>No product sales recorded yet.</p>}
            </Panel>

            <Panel title="Inventory Valuation" subtitle="Current inventory values">
              <div style={{ padding: "15px 4px" }}>
                <div style={{ marginBottom: 24 }}>
                  <div style={{ color: C.muted, fontSize: 12 }}>Stock cost value</div>
                  <strong style={{ display: "block", fontSize: 24, marginTop: 7 }}>{money(summary.stock_cost_value)}</strong>
                </div>
                <div style={{ height: 1, background: "#EDF0F5", marginBottom: 22 }} />
                <div style={{ color: C.muted, fontSize: 12 }}>Stock retail value</div>
                <strong style={{ display: "block", fontSize: 24, marginTop: 7, color: C.blue }}>
                  {money(summary.stock_retail_value)}
                </strong>
                <div style={{ height: 1, background: "#EDF0F5", margin: "22px 0" }} />
                <div style={{ color: C.muted, fontSize: 12 }}>Estimated gross profit</div>
                <strong style={{ display: "block", fontSize: 24, marginTop: 7, color: C.green }}>
                  {money(summary.estimated_gross_profit)}
                </strong>
                <p style={{ color: C.muted, fontSize: 10, lineHeight: 1.5, marginTop: 10 }}>
                  Estimated using current product cost prices; this is not a historical accounting profit.
                </p>
              </div>
            </Panel>
          </div>

          <Panel title="Low Stock Alerts" subtitle="Products at or below their reorder level">
            {lowStock.length ? (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ color: C.muted, textAlign: "left" }}>
                      <th style={{ padding: 11 }}>Product</th>
                      <th style={{ padding: 11 }}>SKU</th>
                      <th style={{ padding: 11 }}>Available Stock</th>
                      <th style={{ padding: 11 }}>Reorder Level</th>
                      <th style={{ padding: 11 }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStock.map((item) => (
                      <tr className="shop-row" key={item.id}
                        style={{ borderTop: "1px solid #EDF0F5" }}>
                        <td style={{ padding: 12, fontWeight: 700 }}>{item.name}</td>
                        <td style={{ padding: 12, color: C.muted }}>{item.sku}</td>
                        <td style={{
                          padding: 12, fontWeight: 800,
                          color: item.quantity <= 0 ? C.red : C.orange,
                        }}>{item.quantity}</td>
                        <td style={{ padding: 12 }}>{item.reorder_level}</td>
                        <td style={{ padding: 12 }}>
                          <span style={{
                            background: item.quantity <= 0 ? "#FCECEF" : "#FFF4E5",
                            color: item.quantity <= 0 ? C.red : C.orange,
                            borderRadius: 20, padding: "5px 9px", fontSize: 10, fontWeight: 750,
                          }}>{item.quantity <= 0 ? "Out of stock" : "Low stock"}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ color: C.green, fontSize: 13 }}>No low-stock products found.</p>
            )}
          </Panel>

          <div style={{
            display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
            gap: 13, marginTop: 20,
          }}>
            {[
              ["Categories", "/categories", Tags],
              ["Products", "/products", Package],
              ["Inventory", "/inventory", Boxes],
              ["Customers", "/customers", Store],
              ["Suppliers", "/suppliers", Store],
              ["Purchases", "/purchases", ShoppingBag],
            ].map(([label, path, Icon]) => (
              <Link className="shop-link" key={path} to={path} style={{
                ...card, display: "flex", alignItems: "center", gap: 12,
                color: C.text, textDecoration: "none",
              }}>
                <span style={{
                  background: C.light, color: C.accent, borderRadius: 10,
                  width: 38, height: 38, display: "grid", placeItems: "center",
                }}><Icon size={18} /></span>
                <strong style={{ fontSize: 12 }}>{label}</strong>
                <ArrowUpRight size={15} style={{ marginLeft: "auto", color: C.muted }} />
              </Link>
            ))}
          </div>

          <p style={{ color: C.muted, fontSize: 10, textAlign: "right", marginTop: 18 }}>
            Reporting period: {data.period || "Last 12 months"} · Organization-scoped database data
          </p>
        </>
      )}
    </main>
  );
}
