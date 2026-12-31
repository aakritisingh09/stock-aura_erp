import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Package, Boxes, AlertTriangle, TrendingUp, TrendingDown,
  RefreshCw, Search, ArrowDownToLine, ArrowUpFromLine,
  SlidersHorizontal, History, X, CheckCircle2, AlertCircle,
  IndianRupee, ChevronLeft, ChevronRight
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import "./InventoryPage.css";

const API = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;

async function request(path, options = {}) {
  const token = localStorage.getItem("stockAuraToken");
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || "Request failed.");
  }
  return data;
}

const records = (data) => Array.isArray(data) ? data : data?.items || [];

const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  })}`;

function StatCard({ icon: Icon, title, value, subtitle, color }) {
  return (
    <div className="inv-stat-card">
      <div className={`inv-stat-icon ${color}`}><Icon size={22} /></div>
      <div className="inv-stat-content">
        <span>{title}</span>
        <strong>{value}</strong>
        <small>{subtitle}</small>
      </div>
    </div>
  );
}

function InventoryPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role_name === "super_admin";
  const canAdjust = ["super_admin", "organization_admin"].includes(user?.role_name);

  const [organizationId, setOrganizationId] = useState(
    user?.organization_id ? String(user.organization_id) : ""
  );
  const [organizations, setOrganizations] = useState([]);
  const [summary, setSummary] = useState(null);
  const [movements, setMovements] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");
  const [movementFilter, setMovementFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [formType, setFormType] = useState("stock-in");
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    product_id: "",
    quantity: 1,
    new_quantity: 0,
    notes: ""
  });

  const notify = (message, type = "success") => {
    setNotice({ message, type });
    window.setTimeout(() => setNotice(null), 4000);
  };

  const loadOrganizations = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const data = await request("/organizations/?page=1&page_size=100");
      setOrganizations(records(data));
    } catch (err) {
      setError(err.message);
    }
  }, [isSuperAdmin]);

  const loadInventory = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const params = new URLSearchParams();
      if (organizationId) params.set("organization_id", organizationId);

      const query = params.toString() ? `?${params}` : "";
      const [summaryData, movementData] = await Promise.all([
        request(`/inventory/summary${query}`),
        request(`/inventory/movements${query}${query ? "&" : "?"}page=${page}&limit=10${search ? `&search=${encodeURIComponent(search)}` : ""}${movementFilter !== "all" ? `&movement_type=${movementFilter}` : ""}`)
      ]);

      setSummary(summaryData);
      setMovements(movementData.items || []);
      setTotalPages(Math.max(1, movementData.pages || 1));

      if (organizationId) {
        const productData = await request(
          `/products/?page=1&page_size=100&organization_id=${organizationId}`
        );
        setProducts(records(productData).filter(p => p.is_active));
      } else {
        setProducts([]);
      }
    } catch (err) {
      setError(err.message || "Unable to load inventory.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [organizationId, page, search, movementFilter]);

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  useEffect(() => {
    setPage(1);
  }, [organizationId, search, movementFilter]);

  const openMovement = (type) => {
    if (!organizationId && isSuperAdmin) {
      notify("Select an organization before changing stock.", "error");
      return;
    }
    setFormType(type);
    setForm({ product_id: "", quantity: 1, new_quantity: 0, notes: "" });
    setShowForm(true);
  };

  const selectedProduct = useMemo(
    () => products.find(p => String(p.id) === String(form.product_id)),
    [products, form.product_id]
  );

  const submitMovement = async (event) => {
    event.preventDefault();

    if (!form.product_id) {
      notify("Please select a product.", "error");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        product_id: Number(form.product_id),
        notes: form.notes || null,
        organization_id: Number(organizationId)
      };

      if (formType === "adjustment") {
        payload.new_quantity = Number(form.new_quantity);
      } else {
        payload.quantity = Number(form.quantity);
      }

      await request(`/inventory/${formType === "adjustment" ? "adjustments" : formType}`, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setShowForm(false);
      notify("Inventory updated successfully.");
      await loadInventory(true);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const movementLabel = (type) => ({
    stock_in: "Stock In",
    stock_out: "Stock Out",
    adjustment: "Adjustment",
    sale: "Sale",
    purchase: "Purchase"
  }[type] || type || "Movement");

  return (
    <div className="inventory-page">
      <div className="inv-heading">
        <div>
          <span className="inv-eyebrow">STOCK-AURA MANAGEMENT</span>
          <h1>Inventory Management</h1>
          <p>Monitor stock levels, track movements and manage inventory across your business.</p>
        </div>
        <button className="inv-refresh-btn" onClick={() => loadInventory(true)} disabled={refreshing}>
          <RefreshCw size={17} className={refreshing ? "inv-spin" : ""} />
          Refresh
        </button>
      </div>

      {notice && (
        <div className={`inv-notice ${notice.type}`}>
          {notice.type === "error" ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          {notice.message}
          <button onClick={() => setNotice(null)}><X size={16} /></button>
        </div>
      )}

      {error && (
        <div className="inv-error">
          <AlertCircle size={19} />
          <span>{error}</span>
          <button onClick={() => loadInventory()}>Retry</button>
        </div>
      )}

      <div className="inv-toolbar">
        <div>
          <span>Viewing inventory for</span>
          <strong>{isSuperAdmin ? "All Organizations / Selected Shop" : user?.organization_name || "Your Organization"}</strong>
        </div>
        {isSuperAdmin && (
          <select value={organizationId} onChange={e => setOrganizationId(e.target.value)}>
            <option value="">All Organizations</option>
            {organizations.map(org => (
              <option key={org.id} value={org.id}>{org.name}</option>
            ))}
          </select>
        )}
      </div>

      <div className="inv-stats-grid">
        <StatCard icon={Package} title="Total Products" value={summary?.total_products ?? "—"} subtitle="Active products" color="blue" />
        <StatCard icon={Boxes} title="Total Stock Units" value={Number(summary?.total_units || 0).toLocaleString("en-IN")} subtitle="Units available" color="purple" />
        <StatCard icon={AlertTriangle} title="Low Stock" value={summary?.low_stock_count ?? "—"} subtitle="Need replenishment" color="orange" />
        <StatCard icon={AlertCircle} title="Out of Stock" value={summary?.out_of_stock_count ?? "—"} subtitle="No units available" color="red" />
      </div>

      <div className="inv-value-grid">
        <div className="inv-value-card">
          <div className="inv-value-icon"><IndianRupee size={20} /></div>
          <div><span>Total Stock Cost Value</span><strong>{money(summary?.stock_cost_value)}</strong><small>Based on product cost price</small></div>
        </div>
        <div className="inv-value-card">
          <div className="inv-value-icon lavender"><TrendingUp size={20} /></div>
          <div><span>Potential Selling Value</span><strong>{money(summary?.stock_selling_value)}</strong><small>Based on current selling price</small></div>
        </div>
      </div>

      <div className="inv-actions">
        <div>
          <h2>Stock Operations</h2>
          <p>Record inventory movements for your products.</p>
        </div>
        {canAdjust && (
          <div className="inv-action-buttons">
            <button className="inv-btn stock-in" onClick={() => openMovement("stock-in")}>
              <ArrowDownToLine size={17} /> Stock In
            </button>
            <button className="inv-btn stock-out" onClick={() => openMovement("stock-out")}>
              <ArrowUpFromLine size={17} /> Stock Out
            </button>
            <button className="inv-btn adjustment" onClick={() => openMovement("adjustment")}>
              <SlidersHorizontal size={17} /> Adjust Stock
            </button>
          </div>
        )}
      </div>

      <div className="inv-alert-grid">
        <section className="inv-panel">
          <div className="inv-panel-heading">
            <div><AlertTriangle size={19} /><h3>Low Stock Alerts</h3></div>
            <span className="inv-count orange">{summary?.low_stock_count || 0}</span>
          </div>
          <div className="inv-alert-list">
            {loading ? <p className="inv-empty">Loading...</p> :
              summary?.low_stock_products?.length ? summary.low_stock_products.map(product => (
                <div className="inv-alert-item" key={product.id}>
                  <span className="inv-product-emoji">{product.emoji || "📦"}</span>
                  <div className="inv-alert-name"><strong>{product.name}</strong><small>{product.sku}</small></div>
                  <div className="inv-quantity"><strong>{product.quantity}</strong><small>Reorder: {product.reorder_level}</small></div>
                </div>
              )) : <p className="inv-empty">No low-stock products. Great job!</p>}
          </div>
        </section>

        <section className="inv-panel">
          <div className="inv-panel-heading">
            <div><AlertCircle size={19} /><h3>Out of Stock</h3></div>
            <span className="inv-count red">{summary?.out_of_stock_count || 0}</span>
          </div>
          <div className="inv-alert-list">
            {loading ? <p className="inv-empty">Loading...</p> :
              summary?.out_of_stock_products?.length ? summary.out_of_stock_products.map(product => (
                <div className="inv-alert-item" key={product.id}>
                  <span className="inv-product-emoji">{product.emoji || "📦"}</span>
                  <div className="inv-alert-name"><strong>{product.name}</strong><small>{product.sku}</small></div>
                  <span className="inv-out-label">Out of stock</span>
                </div>
              )) : <p className="inv-empty">No out-of-stock products.</p>}
          </div>
        </section>
      </div>

      <section className="inv-panel inv-history-panel">
        <div className="inv-history-heading">
          <div>
            <div className="inv-title-with-icon"><History size={20} /><h2>Stock Movement History</h2></div>
            <p>Track every recorded stock operation.</p>
          </div>
          <div className="inv-history-filters">
            <div className="inv-search">
              <Search size={17} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search product or SKU..." />
            </div>
            <select value={movementFilter} onChange={e => setMovementFilter(e.target.value)}>
              <option value="all">All Movements</option>
              <option value="stock_in">Stock In</option>
              <option value="stock_out">Stock Out</option>
              <option value="adjustment">Adjustment</option>
              <option value="sale">Sale</option>
              <option value="purchase">Purchase</option>
            </select>
          </div>
        </div>

        <div className="inv-table-wrap">
          <table className="inv-table">
            <thead><tr>
              <th>PRODUCT</th><th>TYPE</th><th>PREVIOUS</th><th>CHANGE</th><th>NEW STOCK</th><th>NOTES</th><th>DATE</th>
            </tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="7" className="inv-empty">Loading movements...</td></tr> :
                movements.length ? movements.map(item => (
                  <tr key={item.id}>
                    <td><div className="inv-table-product"><span>📦</span><div><strong>{item.product_name}</strong><small>{item.product_sku || `#${item.product_id}`}</small></div></div></td>
                    <td><span className={`inv-type ${item.movement_type}`}>{movementLabel(item.movement_type)}</span></td>
                    <td>{item.previous_quantity}</td>
                    <td className={item.quantity_change >= 0 ? "inv-positive" : "inv-negative"}>
                      {item.quantity_change > 0 ? "+" : ""}{item.quantity_change}
                    </td>
                    <td><strong>{item.new_quantity}</strong></td>
                    <td>{item.notes || "—"}</td>
                    <td>{item.created_at ? new Date(item.created_at).toLocaleString("en-IN") : "—"}</td>
                  </tr>
                )) : <tr><td colSpan="7" className="inv-empty">No stock movements found.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="inv-pagination">
          <span>Page {page} of {totalPages}</span>
          <div>
            <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft size={17} /></button>
            <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight size={17} /></button>
          </div>
        </div>
      </section>

      {showForm && (
        <div className="inv-modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowForm(false)}>
          <form className="inv-modal" onSubmit={submitMovement}>
            <div className="inv-modal-heading">
              <div>
                <span className="inv-eyebrow">INVENTORY OPERATION</span>
                <h2>{formType === "stock-in" ? "Add Stock" : formType === "stock-out" ? "Remove Stock" : "Adjust Stock"}</h2>
              </div>
              <button type="button" className="inv-close" onClick={() => setShowForm(false)}><X size={20} /></button>
            </div>

            <label>Product *
              <select required value={form.product_id} onChange={e => {
                const product = products.find(p => String(p.id) === e.target.value);
                setForm(f => ({
                  ...f,
                  product_id: e.target.value,
                  new_quantity: product?.quantity ?? 0
                }));
              }}>
                <option value="">Select product</option>
                {products.map(p => <option key={p.id} value={p.id}>{p.name} — {p.sku} (Stock: {p.quantity})</option>)}
              </select>
            </label>

            {selectedProduct && (
              <div className="inv-current-stock">
                <span>Current stock</span><strong>{selectedProduct.quantity} {selectedProduct.unit}</strong>
              </div>
            )}

            {formType === "adjustment" ? (
              <label>New Actual Quantity *
                <input type="number" min="0" required value={form.new_quantity}
                  onChange={e => setForm(f => ({ ...f, new_quantity: e.target.value }))} />
              </label>
            ) : (
              <label>Quantity *
                <input type="number" min="1" required value={form.quantity}
                  onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))} />
              </label>
            )}

            <label>Notes
              <textarea rows="3" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Enter reason or reference..." />
            </label>

            <div className="inv-modal-actions">
              <button type="button" className="inv-cancel-btn" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="inv-submit-btn" disabled={saving || !products.length}>
                {saving ? "Saving..." : "Save Movement"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default InventoryPage;
