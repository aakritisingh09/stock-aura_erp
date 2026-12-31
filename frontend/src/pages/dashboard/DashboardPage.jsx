import { useCallback, useEffect, useState } from "react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, BarChart, Bar, PieChart, Pie,
  Cell, Legend,
} from "recharts";
import {
  Building2, Tags, Package, Boxes, AlertTriangle,
  RefreshCw, TrendingUp, IndianRupee, ShoppingBag,
  Activity, Clock, ArrowUpRight, Store, UserCheck, Users,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const API_BASE = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;

const palette = {
  blue: "#4580B8",
  darkBlue: "#315F91",
  lavender: "#AFA0D6",
  lavenderLight: "#EEEAF8",
  accent: "#6D62A8",
  background: "#F4F6FB",
  text: "#29364B",
  muted: "#7D899D",
  success: "#16866A",
  warning: "#D28A35",
  danger: "#C85C72",
};

const chartColors = [
  palette.blue, palette.lavender, palette.success,
  palette.warning, palette.accent, "#65A7A0", "#B98B75",
];

const cardStyle = {
  background: "#fff",
  border: "1px solid #E5EAF2",
  borderRadius: 16,
  padding: 21,
  boxShadow: "0 4px 18px #29364B08",
  minWidth: 0,
};

const money = (value) => `\u20B9${Number(value || 0).toLocaleString("en-IN", {
  maximumFractionDigits: 0,
})}`;

function MetricCard({ icon: Icon, label, value, note, color, isMoney = false }) {
  return (
    <div className="dashboard-metric-card" style={{
      ...cardStyle,
      padding: 19,
      transition: "transform .25s ease, box-shadow .25s ease",
      animation: "dashboardCardIn .55s ease both",
    }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "translateY(-4px)";
        e.currentTarget.style.boxShadow = "0 12px 28px #29364B12";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "0 4px 18px #29364B08";
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ color: palette.muted, fontSize: 13, fontWeight: 650 }}>{label}</span>
        <span style={{
          width: 40, height: 40, borderRadius: 12,
          display: "grid", placeItems: "center",
          color, background: `${color}18`,
        }}><Icon size={19} /></span>
      </div>
      <div style={{
        fontSize: 27, fontWeight: 800, color: palette.text,
        marginTop: 14, letterSpacing: "-.7px",
      }}>
        {isMoney ? money(value) : Number(value || 0).toLocaleString("en-IN")}
      </div>
      <div style={{ color: palette.muted, fontSize: 12, marginTop: 5 }}>{note}</div>
    </div>
  );
}

function Panel({ title, icon: Icon, children, subtitle }) {
  return (
    <section className="dashboard-panel" style={cardStyle}>
      <div style={{
        display: "flex", justifyContent: "space-between",
        alignItems: "center", gap: 12, marginBottom: 5,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <span style={{
            width: 34, height: 34, borderRadius: 10,
            display: "grid", placeItems: "center",
            background: palette.lavenderLight, color: palette.accent,
          }}><Icon size={17} /></span>
          <h2 style={{ fontSize: 15, margin: 0, fontWeight: 750 }}>{title}</h2>
        </div>
      </div>
      {subtitle && <p style={{ color: palette.muted, fontSize: 11, margin: "5px 0 13px 43px" }}>{subtitle}</p>}
      {children}
    </section>
  );
}

const tooltipStyle = {
  borderRadius: 10,
  border: "1px solid #E5EAF2",
  boxShadow: "0 5px 20px #29364B15",
  fontSize: 12,
};

export default function DashboardPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role_name === "super_admin";

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("stockAuraToken");
      const response = await fetch(`${API_BASE}/dashboard/overview`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "Unable to load dashboard analytics.");
      }
      setData(result);
    } catch (err) {
      setError(err.message || "Unable to connect to the dashboard API.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const stats = data || {};
  const inventory = stats.inventory || {};
  const sales = stats.sales || {};
  const purchases = stats.purchases || {};

  return (
    <div className="dashboard-page" style={{
      width: "100%", maxWidth: "none", boxSizing: "border-box",
      padding: "clamp(16px, 2vw, 30px)",
      color: palette.text, minHeight: "100%",
      background: "linear-gradient(135deg,#F4F6FB 0%,#F1EFF9 52%,#F7F8FC 100%)",
    }}>
      <style>{`
        @keyframes dashboardCardIn {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes dashboardPulse {
          0%,100% { opacity: 1; }
          50% { opacity: .55; }
        }
        .dashboard-refresh:hover { filter: brightness(.97); }
        .dashboard-table-row:hover { background: #F7F8FC; }
        .dashboard-chart { width: 100%; height: 320px; min-width: 0; }

        .dashboard-metric-card {
          position: relative;
          overflow: hidden;
          isolation: isolate;
          transition: transform .28s cubic-bezier(.2,.8,.2,1),
                      box-shadow .28s ease, border-color .28s ease !important;
          animation: dashboardCardIn .55s ease both;
        }
        .dashboard-metric-card::before {
          content: "";
          position: absolute;
          width: 120px;
          height: 120px;
          right: -55px;
          top: -60px;
          border-radius: 50%;
          background: linear-gradient(135deg,#4580B822,#AFA0D633);
          transition: transform .4s ease, opacity .3s ease;
          z-index: -1;
        }
        .dashboard-metric-card:hover {
          transform: translateY(-8px) scale(1.015) !important;
          box-shadow: 0 15px 32px #315F9120 !important;
          border-color: #AFA0D655 !important;
        }
        .dashboard-metric-card:hover::before {
          transform: scale(2.2);
        }
        .dashboard-metric-card > div:first-child > span:last-child {
          transition: transform .3s ease, box-shadow .3s ease;
        }
        .dashboard-metric-card:hover > div:first-child > span:last-child {
          transform: rotate(-9deg) scale(1.12);
          box-shadow: 0 5px 13px #315F9118;
        }
        .dashboard-customer-chart { height: 300px; }

        .dashboard-page { max-width: none !important; }
        .dashboard-chart-row { width: 100%; min-width: 0; align-items: stretch; }
        .dashboard-panel {
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
          transition: transform .25s ease, box-shadow .25s ease;
          animation: dashboardCardIn .65s ease both;
        }
        .dashboard-panel:hover {
          transform: translateY(-3px);
          box-shadow: 0 12px 28px #29364B12;
        }
        .dashboard-chart {
          width: 100%;
          height: 320px;
          min-width: 0;
        }
        .dashboard-primary-row > :first-child { animation-delay: .08s; }
        .dashboard-primary-row > :last-child { animation-delay: .16s; }
        .dashboard-secondary-row > :first-child { animation-delay: .22s; }
        .dashboard-secondary-row > :last-child { animation-delay: .30s; }
        .dashboard-bottom-row > :first-child { animation-delay: .36s; }
        .dashboard-bottom-row > :last-child { animation-delay: .42s; }

        @media(max-width:1050px) {
          .dashboard-primary-row {
            grid-template-columns: minmax(0,1.3fr) minmax(260px,.9fr) !important;
          }
        }
        @media(max-width:820px) {
          .dashboard-primary-row,
          .dashboard-secondary-row,
          .dashboard-bottom-row {
            grid-template-columns: minmax(0,1fr) !important;
          }
          .dashboard-chart { height: 290px; }
          .dashboard-customer-chart { height: 270px; }
        }
        @media(max-width:500px) {
          .dashboard-chart { height: 250px; }
          .dashboard-customer-chart { height: 240px; }
          .dashboard-panel { padding: 15px !important; }
        }
      `}</style>

      <div style={{
        display: "flex", justifyContent: "space-between",
        alignItems: "center", gap: 15, flexWrap: "wrap", marginBottom: 23,
      }}>
        <div>
          <div style={{
            color: palette.accent, fontSize: 10, fontWeight: 850,
            letterSpacing: ".16em", marginBottom: 7,
          }}>STOCK-AURA ANALYTICS</div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 850 }}>Overview</h1>
          <p style={{ margin: "7px 0 0", color: palette.muted, fontSize: 13 }}>
            {isSuperAdmin
              ? "Live business performance across all organizations."
              : "Live sales and inventory performance for your organization."}
          </p>
        </div>
        <button className="dashboard-refresh" onClick={loadDashboard} disabled={loading}
          style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            border: 0, borderRadius: 10, padding: "11px 16px",
            background: palette.lavenderLight, color: palette.accent,
            fontWeight: 750, cursor: loading ? "wait" : "pointer",
          }}>
          <RefreshCw size={15} style={loading ? { animation: "dashboardPulse 1s infinite" } : {}} />
          {loading ? "Refreshing..." : "Refresh Data"}
        </button>
      </div>

      {error && (
        <div style={{
          padding: 14, marginBottom: 18, borderRadius: 11,
          background: "#FCECEF", color: palette.danger, fontSize: 13,
        }}>{error}</div>
      )}

      {loading && !data ? (
        <div style={{
          ...cardStyle, padding: 60, textAlign: "center",
          color: palette.muted, animation: "dashboardPulse 1.2s infinite",
        }}>Loading live database analytics...</div>
      ) : data && (
        <>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(185px,1fr))",
            gap: 14, marginBottom: 18,
          }}>

            {isSuperAdmin && (
              <>
                <MetricCard icon={Store} label="Total Shops"
                  value={stats.shops?.total}
                  note="Registered businesses"
                  color={palette.blue} />
                <MetricCard icon={Store} label="Open Shops"
                  value={stats.shops?.open}
                  note="Currently active businesses"
                  color={palette.success} />
                <MetricCard icon={Store} label="Closed Shops"
                  value={stats.shops?.closed}
                  note="Inactive businesses"
                  color={palette.danger} />
                <MetricCard icon={UserCheck} label="Active Admins"
                  value={stats.admins?.active}
                  note="Active organization administrators"
                  color={palette.accent} />
              </>
            )}
            <MetricCard icon={Users} label="Today's Customers"
              value={stats.customers?.today}
              note={`${stats.customers?.new_today || 0} newly registered today`}
              color={palette.success} />
            <MetricCard icon={IndianRupee} label="Total Revenue"
              value={sales.revenue} note={`${sales.count || 0} completed sales in the last 6 months`}
              color={palette.success} isMoney />
            <MetricCard icon={ShoppingBag} label="Purchases"
              value={purchases.total} note={`${purchases.count || 0} received purchases in the last 6 months`}
              color={palette.accent} isMoney />
            <MetricCard icon={Package} label="Products"
              value={stats.products?.total}
              note={`${stats.products?.active || 0} active products`}
              color={palette.blue} />
            <MetricCard icon={Boxes} label="Stock Units"
              value={inventory.total_units}
              note={`Inventory cost ${money(inventory.cost_value)}`}
              color={palette.success} />
            <MetricCard icon={AlertTriangle} label="Low Stock"
              value={inventory.low_stock}
              note={`${inventory.out_of_stock || 0} products out of stock`}
              color={palette.warning} />
          </div>

          <div className="dashboard-chart-row dashboard-primary-row" style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1.6fr) minmax(300px,0.9fr)",
            gap: 17, marginBottom: 17,
          }}>
            <Panel title="Revenue vs Purchases" icon={TrendingUp}
              subtitle="Monthly totals from completed sales and received purchases">
              <div className="dashboard-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats.monthly || []} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="stockAuraRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={palette.blue} stopOpacity={0.32} />
                        <stop offset="95%" stopColor={palette.blue} stopOpacity={0.015} />
                      </linearGradient>
                      <linearGradient id="stockAuraPurchaseGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={palette.lavender} stopOpacity={0.3} />
                        <stop offset="95%" stopColor={palette.lavender} stopOpacity={0.015} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#E9EDF4" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false}
                      tick={{ fill: palette.muted, fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false}
                      tick={{ fill: palette.muted, fontSize: 10 }}
                      tickFormatter={(v) => v >= 100000 ? `\u20B9${(v / 100000).toFixed(1)}L` : `\u20B9${Math.round(v / 1000)}k`} />
                    <Tooltip contentStyle={tooltipStyle}
                      formatter={(value, name) => [money(value), name]} />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                    <Area type="monotone" dataKey="revenue" name="Revenue"
                      stroke={palette.blue} strokeWidth={3}
                      fill="url(#stockAuraRevenueGradient)"
                      activeDot={{ r: 6 }} dot={{ r: 3 }}
                      isAnimationActive animationDuration={1300} animationEasing="ease-out" />
                    <Area type="monotone" dataKey="purchases" name="Purchases"
                      stroke={palette.lavender} strokeWidth={3}
                      fill="url(#stockAuraPurchaseGradient)"
                      activeDot={{ r: 6 }} dot={{ r: 3 }}
                      isAnimationActive animationDuration={1500} animationEasing="ease-out" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Inventory Health" icon={Boxes}
              subtitle="Active products grouped by current stock condition">
              <div className="dashboard-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={inventory.stock_distribution || []}
                      dataKey="value" nameKey="name"
                      cx="50%" cy="47%" innerRadius={65} outerRadius={98}
                      paddingAngle={4} cornerRadius={5}
                      isAnimationActive animationDuration={1300} animationEasing="ease-out">
                      {(inventory.stock_distribution || []).map((entry, index) => (
                        <Cell key={entry.name}
                          fill={[palette.success, palette.warning, palette.danger][index]}
                          stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend verticalAlign="bottom" height={28}
                      wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="dashboard-chart-row dashboard-secondary-row" style={{
            display: "grid",
            gridTemplateColumns: "repeat(2,minmax(0,1fr))",
            gap: 17, marginBottom: 17,
          }}>
            <Panel title="Top Selling Products" icon={TrendingUp}
              subtitle="Ranked by units sold during the last six months">
              {(stats.top_products || []).length ? (
                <div className="dashboard-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.top_products || []}
                      layout="vertical" margin={{ top: 5, right: 18, left: 12, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="#E9EDF4" />
                      <XAxis type="number" axisLine={false} tickLine={false}
                        tick={{ fill: palette.muted, fontSize: 10 }} />
                      <YAxis type="category" dataKey="name" width={105}
                        axisLine={false} tickLine={false}
                        tick={{ fill: palette.text, fontSize: 10 }} />
                      <Tooltip contentStyle={tooltipStyle}
                        formatter={(value) => [`${value} units`, "Sold"]} />
                      <Bar dataKey="units" name="Units Sold" radius={[0, 7, 7, 0]}
                        isAnimationActive animationDuration={1400} animationEasing="ease-out" barSize={19}>
                        {(stats.top_products || []).map((entry, index) => (
                          <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div style={{ padding: 40, textAlign: "center", color: palette.muted, fontSize: 13 }}>
                  No completed sale items found yet.
                </div>
              )}
            </Panel>

            <Panel title="Category-wise Sales" icon={Tags}
              subtitle="Sales amount grouped by product category">
              {(stats.category_sales || []).length ? (
                <div className="dashboard-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={stats.category_sales || []}
                        dataKey="value" nameKey="name"
                        cx="50%" cy="45%" outerRadius={88}
                        innerRadius={48} paddingAngle={3}
                        isAnimationActive animationDuration={1450} animationEasing="ease-out">
                        {(stats.category_sales || []).map((entry, index) => (
                          <Cell key={entry.name}
                            fill={chartColors[index % chartColors.length]} stroke="none" />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle}
                        formatter={(value) => [money(value), "Sales"]} />
                      <Legend verticalAlign="bottom" height={35}
                        wrapperStyle={{ fontSize: 10 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div style={{ padding: 40, textAlign: "center", color: palette.muted, fontSize: 13 }}>
                  Category sales will appear after completed sales are recorded.
                </div>
              )}
            </Panel>
          </div>


          <div className="dashboard-customer-row" style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr)",
            gap: 17,
            marginBottom: 17,
          }}>
            <Panel title="Daily Customer Activity" icon={Users}
              subtitle="Unique customers with completed sales during the last seven days">
              <div className="dashboard-chart dashboard-customer-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.customers?.daily_trend || []}
                    margin={{ top: 15, right: 18, left: 4, bottom: 5 }}>
                    <defs>
                      <linearGradient id="customerBarGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={palette.blue} stopOpacity={1} />
                        <stop offset="100%" stopColor={palette.lavender} stopOpacity={0.72} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#E9EDF4" />
                    <XAxis dataKey="day" axisLine={false} tickLine={false}
                      tick={{ fill: palette.muted, fontSize: 12 }} />
                    <YAxis allowDecimals={false} axisLine={false} tickLine={false}
                      tick={{ fill: palette.muted, fontSize: 11 }} />
                    <Tooltip contentStyle={tooltipStyle}
                      formatter={(value) => [value, "Unique customers"]} />
                    <Bar dataKey="customers" name="Customers"
                      fill="url(#customerBarGradient)"
                      radius={[8, 8, 0, 0]} barSize={42}
                      isAnimationActive animationDuration={1400}
                      animationEasing="ease-out" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="dashboard-chart-row dashboard-bottom-row" style={{
            display: "grid",
            gridTemplateColumns: "repeat(2,minmax(0,1fr))",
            gap: 17,
          }}>
            <Panel title="Low Stock Alerts" icon={AlertTriangle}
              subtitle="Products at or below their reorder level">
              {(stats.low_stock_items || []).length ? (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr style={{ color: palette.muted, textAlign: "left" }}>
                        <th style={{ padding: "10px 7px" }}>Product</th>
                        {isSuperAdmin && <th style={{ padding: "10px 7px" }}>Business</th>}
                        <th style={{ padding: "10px 7px" }}>Stock</th>
                        <th style={{ padding: "10px 7px" }}>Reorder</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.low_stock_items.map((item) => (
                        <tr key={item.id} className="dashboard-table-row"
                          style={{ borderTop: "1px solid #EDF0F5" }}>
                          <td style={{ padding: "11px 7px", fontWeight: 650 }}>
                            {item.name}
                            <div style={{ color: palette.muted, fontSize: 10 }}>{item.sku}</div>
                          </td>
                          {isSuperAdmin && <td style={{ padding: "11px 7px", color: palette.muted }}>{item.organization}</td>}
                          <td style={{
                            padding: "11px 7px", fontWeight: 800,
                            color: item.quantity <= 0 ? palette.danger : palette.warning,
                          }}>{item.quantity}</td>
                          <td style={{ padding: "11px 7px", color: palette.muted }}>{item.reorder_level}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ padding: 32, textAlign: "center", color: palette.success, fontSize: 13 }}>
                  <Boxes size={24} style={{ marginBottom: 8 }} />
                  <div>All active products have healthy stock.</div>
                </div>
              )}
            </Panel>

            <Panel title="Recent Sales" icon={Clock}
              subtitle="Latest completed invoices">
              {(stats.recent_sales || []).length ? (
                <div style={{ display: "grid", gap: 0 }}>
                  {stats.recent_sales.map((item, index) => (
                    <div key={`${item.invoice_number}-${index}`} style={{
                      display: "flex", alignItems: "center",
                      justifyContent: "space-between", gap: 12,
                      padding: "12px 2px",
                      borderBottom: index === stats.recent_sales.length - 1 ? 0 : "1px solid #EDF0F5",
                    }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 12 }}>{item.invoice_number}</div>
                        <div style={{ color: palette.muted, fontSize: 10, marginTop: 4 }}>
                          {isSuperAdmin ? `${item.organization} ? ` : ""}
                          {item.created_at ? new Date(item.created_at).toLocaleDateString("en-IN") : "?"}
                        </div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div style={{ color: palette.success, fontWeight: 800, fontSize: 13 }}>
                          {money(item.amount)}
                        </div>
                        <div style={{ color: palette.muted, fontSize: 10, marginTop: 3 }}>
                          {item.payment_status || "?"}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: 32, textAlign: "center", color: palette.muted, fontSize: 13 }}>
                  No completed sales recorded yet.
                </div>
              )}
            </Panel>
          </div>

          <div style={{
            marginTop: 16, display: "flex", alignItems: "center",
            justifyContent: "space-between", gap: 10, flexWrap: "wrap",
            color: palette.muted, fontSize: 10,
          }}>
            <span>
              <Activity size={12} style={{ verticalAlign: "middle", marginRight: 5 }} />
              Live database analytics ? {isSuperAdmin ? "All organizations" : "Your organization"}
            </span>
            <span>
              Updated {stats.generated_at
                ? new Date(stats.generated_at).toLocaleString("en-IN")
                : "?"}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
