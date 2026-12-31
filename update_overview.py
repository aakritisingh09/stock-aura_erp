from pathlib import Path

root = Path(r"D:\STOCK-AURA\frontend\src")

dashboard = r'''import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2, Tags, Package, Boxes, AlertTriangle,
  RefreshCw, TrendingUp, Store, Activity
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { catalogService } from "../../services/catalogService";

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

function MetricCard({ icon: Icon, label, value, note, color }) {
  return (
    <div style={{
      background: "white", border: "1px solid #E5EAF2",
      borderRadius: 15, padding: 20,
      boxShadow: "0 4px 16px #29364B08",
      minWidth: 0,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ color: palette.muted, fontSize: 13, fontWeight: 600 }}>{label}</span>
        <span style={{
          width: 40, height: 40, borderRadius: 11,
          display: "grid", placeItems: "center",
          color, background: `${color}18`,
        }}><Icon size={20} /></span>
      </div>
      <div style={{ fontSize: 29, fontWeight: 800, color: palette.text, marginTop: 15 }}>
        {Number(value || 0).toLocaleString("en-IN")}
      </div>
      <div style={{ color: palette.muted, fontSize: 12, marginTop: 5 }}>{note}</div>
    </div>
  );
}

function DistributionRow({ label, count, total, color }) {
  const percentage = total ? Math.min(100, (count / total) * 100) : 0;
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
        <span style={{ color: palette.text, fontSize: 13, fontWeight: 600 }}>{label}</span>
        <span style={{ color: palette.muted, fontSize: 12 }}>{count.toLocaleString("en-IN")}</span>
      </div>
      <div style={{ height: 9, background: "#EEF1F6", borderRadius: 20, overflow: "hidden" }}>
        <div style={{
          height: "100%", width: `${percentage}%`,
          background: color, borderRadius: 20, transition: "width .5s ease",
        }} />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role_name === "super_admin";
  const organizationId = user?.organization_id;

  const [organizations, setOrganizations] = useState([]);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      if (!isSuperAdmin && !organizationId) {
        throw new Error("Your account is not linked to an organization.");
      }

      const filters = isSuperAdmin ? {} : { organization_id: organizationId };

      const [orgResult, categoryResult, productResult] = await Promise.all([
        isSuperAdmin
          ? catalogService.getOrganizations()
          : Promise.resolve({ items: [] }),
        catalogService.getCategories(filters),
        catalogService.getProducts(filters),
      ]);

      setOrganizations(orgResult.items || []);
      setCategories(categoryResult.items || []);
      setProducts(productResult.items || []);
    } catch (err) {
      setError(err.message || "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, organizationId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const stats = useMemo(() => {
    const activeProducts = products.filter((p) => p.is_active);
    const totalStock = products.reduce((sum, p) => sum + Math.max(0, Number(p.quantity || 0)), 0);
    const lowStock = activeProducts.filter((p) => {
      const quantity = Number(p.quantity || 0);
      const reorder = Number(p.reorder_level || 0);
      return quantity > 0 && quantity <= reorder;
    });
    const outOfStock = activeProducts.filter((p) => Number(p.quantity || 0) <= 0);

    return {
      organizations: organizations.length,
      activeOrganizations: organizations.filter((o) => o.is_active).length,
      categories: categories.length,
      activeCategories: categories.filter((c) => c.is_active).length,
      products: products.length,
      activeProducts: activeProducts.length,
      totalStock,
      lowStock: lowStock.length,
      outOfStock: outOfStock.length,
    };
  }, [organizations, categories, products]);

  const categoryDistribution = useMemo(() => {
    return categories
      .map((category) => ({
        name: category.name,
        count: products.filter((product) => product.category_id === category.id).length,
      }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
  }, [categories, products]);

  const businessDistribution = useMemo(() => {
    const counts = {};
    organizations.forEach((org) => {
      const type = org.business_type || "general";
      counts[type] = (counts[type] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [organizations]);

  const stockHealth = [
    {
      label: "Healthy stock",
      count: Math.max(0, stats.activeProducts - stats.lowStock - stats.outOfStock),
      color: palette.success,
    },
    { label: "Low stock", count: stats.lowStock, color: palette.warning },
    { label: "Out of stock", count: stats.outOfStock, color: palette.danger },
  ];

  const totalStockProducts = stockHealth.reduce((sum, item) => sum + item.count, 0);

  return (
    <div style={{ padding: 26, color: palette.text, minHeight: "100%" }}>
      <div style={{
        display: "flex", justifyContent: "space-between",
        alignItems: "center", gap: 15, flexWrap: "wrap", marginBottom: 25,
      }}>
        <div>
          <div style={{
            color: palette.accent, fontSize: 11, fontWeight: 800,
            letterSpacing: ".13em", marginBottom: 7,
          }}>STOCK-AURA ANALYTICS</div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>Overview</h1>
          <p style={{ margin: "7px 0 0", color: palette.muted, fontSize: 13 }}>
            {isSuperAdmin
              ? "Live business and inventory overview across all organizations."
              : "Live inventory overview for your organization."}
          </p>
        </div>
        <button onClick={loadDashboard} disabled={loading} style={{
          display: "inline-flex", alignItems: "center", gap: 8,
          border: 0, borderRadius: 10, padding: "11px 16px",
          background: palette.lavenderLight, color: palette.accent,
          fontWeight: 700, cursor: "pointer",
        }}>
          <RefreshCw size={16} /> {loading ? "Refreshing..." : "Refresh Data"}
        </button>
      </div>

      {error && (
        <div style={{
          padding: 14, marginBottom: 20, borderRadius: 10,
          background: "#FCECEF", color: palette.danger, fontSize: 13,
        }}>{error}</div>
      )}

      {loading ? (
        <div style={{
          padding: 60, textAlign: "center", color: palette.muted,
          background: "white", borderRadius: 15,
        }}>Loading live database statistics...</div>
      ) : (
        <>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))",
            gap: 16, marginBottom: 22,
          }}>
            {isSuperAdmin && (
              <MetricCard
                icon={Building2} label="Organizations"
                value={stats.organizations}
                note={`${stats.activeOrganizations} active businesses`}
                color={palette.blue}
              />
            )}
            <MetricCard
              icon={Tags} label="Categories"
              value={stats.categories}
              note={`${stats.activeCategories} active categories`}
              color={palette.accent}
            />
            <MetricCard
              icon={Package} label="Products"
              value={stats.products}
              note={`${stats.activeProducts} active products`}
              color={palette.blue}
            />
            <MetricCard
              icon={Boxes} label="Total Stock Units"
              value={stats.totalStock}
              note="Sum of product quantities"
              color={palette.success}
            />
            <MetricCard
              icon={AlertTriangle} label="Low Stock Products"
              value={stats.lowStock}
              note="At or below reorder level"
              color={palette.warning}
            />
            <MetricCard
              icon={Activity} label="Out of Stock"
              value={stats.outOfStock}
              note="Active products with zero quantity"
              color={palette.danger}
            />
          </div>

          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))",
            gap: 18, marginBottom: 20,
          }}>
            <section style={{
              background: "white", border: "1px solid #E5EAF2",
              borderRadius: 15, padding: 22,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 22 }}>
                <Boxes size={19} color={palette.blue} />
                <h2 style={{ fontSize: 16, margin: 0 }}>Stock Health</h2>
              </div>
              {stockHealth.map((item) => (
                <DistributionRow
                  key={item.label} label={item.label}
                  count={item.count} total={totalStockProducts}
                  color={item.color}
                />
              ))}
              {!stats.activeProducts && (
                <p style={{ color: palette.muted, fontSize: 13 }}>No active products in the database yet.</p>
              )}
              <div style={{
                display: "flex", justifyContent: "space-between",
                borderTop: "1px solid #EDF0F5", paddingTop: 14, marginTop: 5,
                fontSize: 12, color: palette.muted,
              }}>
                <span>Active products analyzed</span>
                <strong style={{ color: palette.text }}>{stats.activeProducts}</strong>
              </div>
            </section>

            <section style={{
              background: "white", border: "1px solid #E5EAF2",
              borderRadius: 15, padding: 22,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 22 }}>
                <Tags size={19} color={palette.accent} />
                <h2 style={{ fontSize: 16, margin: 0 }}>Category-wise Products</h2>
              </div>
              {categoryDistribution.length ? categoryDistribution.map((item, index) => (
                <DistributionRow
                  key={item.name} label={item.name}
                  count={item.count} total={products.length}
                  color={[palette.blue, palette.lavender, palette.success, palette.warning, "#8B9CC7", "#65A7A0", "#B98B75"][index]}
                />
              )) : (
                <p style={{ color: palette.muted, fontSize: 13 }}>No category-linked products found.</p>
              )}
              <div style={{
                borderTop: "1px solid #EDF0F5", paddingTop: 14,
                marginTop: 5, fontSize: 12, color: palette.muted,
              }}>Showing up to 7 categories with products.</div>
            </section>
          </div>

          {isSuperAdmin && (
            <section style={{
              background: "white", border: "1px solid #E5EAF2",
              borderRadius: 15, padding: 22, marginBottom: 20,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 20 }}>
                <Store size={19} color={palette.blue} />
                <h2 style={{ fontSize: 16, margin: 0 }}>Organizations by Business Type</h2>
              </div>
              {businessDistribution.length ? businessDistribution.map(([type, count], index) => (
                <DistributionRow
                  key={type}
                  label={type.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}
                  count={count}
                  total={organizations.length}
                  color={[palette.blue, palette.lavender, palette.success, palette.warning, palette.accent][index % 5]}
                />
              )) : (
                <p style={{ color: palette.muted, fontSize: 13 }}>No organizations registered yet.</p>
              )}
            </section>
          )}

          <section style={{
            background: "white", border: "1px solid #E5EAF2",
            borderRadius: 15, padding: 22,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 12 }}>
              <TrendingUp size={19} color={palette.accent} />
              <h2 style={{ fontSize: 16, margin: 0 }}>Sales & Purchase Activity</h2>
            </div>
            <div style={{
              borderRadius: 11, padding: 20, background: "#F7F8FC",
              color: palette.muted, fontSize: 13, lineHeight: 1.7,
            }}>
              Sales and purchase analytics will appear here when transaction records are available.
              The current database catalog contains organization, category and product records;
              no revenue or order totals are fabricated.
            </div>
          </section>
        </>
      )}
    </div>
  );
}
'''

path = root / "pages" / "dashboard" / "DashboardPage.jsx"
path.parent.mkdir(parents=True, exist_ok=True)
path.write_text(dashboard, encoding="utf-8")
print("Created database-driven DashboardPage.jsx")

app_path = root / "App.jsx"
app = app_path.read_text(encoding="utf-8")

marker = 'import { AuthProvider, useAuth } from "./context/AuthContext";'
new_import = marker + '\nimport DashboardPage from "./pages/dashboard/DashboardPage";'

if 'from "./pages/dashboard/DashboardPage"' not in app:
    if marker not in app:
        raise SystemExit("Could not find AuthContext import in App.jsx")
    app = app.replace(marker, new_import, 1)

old_route = '<Route path="/dashboard" element={<Dashboard />} />'
new_route = '<Route path="/dashboard" element={<DashboardPage />} />'

if old_route not in app:
    raise SystemExit("Could not find existing dashboard route")
app = app.replace(old_route, new_route, 1)

app_path.write_text(app, encoding="utf-8")
print("Connected Overview route to DashboardPage.jsx")
