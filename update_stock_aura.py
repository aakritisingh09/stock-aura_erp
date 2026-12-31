from pathlib import Path

root = Path(r"D:\STOCK-AURA\frontend\src")

# 1. Catalog service: JWT + fetch every API page
service = r'''const API_BASE =
  `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;

async function request(endpoint, options = {}) {
  const token = localStorage.getItem("stockAuraToken");
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      message = data.detail || message;
    } catch {}
    throw new Error(typeof message === "string" ? message : JSON.stringify(message));
  }

  if (response.status === 204) return null;
  return response.json();
}

const queryString = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  });
  return query.toString();
};

async function fetchAll(endpoint, params = {}) {
  const pageSize = 100;
  const first = await request(`${endpoint}?${queryString({
    ...params, page: 1, page_size: pageSize,
  })}`);

  const items = [...(first.items || [])];
  const totalPages = Number(first.total_pages || 1);

  for (let page = 2; page <= totalPages; page++) {
    const result = await request(`${endpoint}?${queryString({
      ...params, page, page_size: pageSize,
    })}`);
    items.push(...(result.items || []));
  }

  return {
    ...first,
    items,
    total: Number(first.total ?? items.length),
    page: 1,
    page_size: pageSize,
    total_pages: 1,
  };
}

export const catalogService = {
  getOrganizations: (params = {}) => fetchAll("/organizations/", params),
  getCategories: (params = {}) => fetchAll("/categories/", params),
  getProducts: (params = {}) => fetchAll("/products/", params),

  getCategory: (id) => request(`/categories/${id}`),
  createCategory: (data) => request("/categories/", {
    method: "POST", body: JSON.stringify(data),
  }),
  updateCategory: (id, data) => request(`/categories/${id}`, {
    method: "PUT", body: JSON.stringify(data),
  }),
  deleteCategory: (id) => request(`/categories/${id}`, { method: "DELETE" }),

  getProduct: (id) => request(`/products/${id}`),
  createProduct: (data) => request("/products/", {
    method: "POST", body: JSON.stringify(data),
  }),
  updateProduct: (id, data) => request(`/products/${id}`, {
    method: "PUT", body: JSON.stringify(data),
  }),
  deleteProduct: (id) => request(`/products/${id}`, { method: "DELETE" }),

  createOrganization: (data) => request("/organizations/", {
    method: "POST", body: JSON.stringify(data),
  }),
  updateOrganization: (id, data) => request(`/organizations/${id}`, {
    method: "PUT", body: JSON.stringify(data),
  }),
};
'''
(root / "services" / "catalogService.js").write_text(service, encoding="utf-8")
print("Updated catalogService.js")

# 2. Database-connected Organizations page
org_dir = root / "pages" / "organizations"
org_dir.mkdir(parents=True, exist_ok=True)

org_page = r'''import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2, Search, RefreshCw, Plus, X, Store,
  CheckCircle2, AlertCircle, MapPin, Mail, Phone
} from "lucide-react";
import { catalogService } from "../../services/catalogService";

const initialForm = {
  name: "", code: "", business_type: "fashion", email: "",
  phone: "", address: "", city: "", state: "", pincode: "",
};

const businessTypes = [
  ["fashion", "Fashion & Clothing"],
  ["grocery", "Grocery & Supermarket"],
  ["electronics", "Electronics"],
  ["pharmacy", "Pharmacy"],
  ["furniture", "Furniture"],
  ["general", "General Retail"],
];

const styles = {
  page: { padding: "28px", color: "#29364B" },
  heading: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 24 },
  title: { margin: 0, fontSize: 27, fontWeight: 750 },
  muted: { color: "#7D899D", fontSize: 13, marginTop: 6 },
  button: { display: "inline-flex", alignItems: "center", gap: 8, border: 0, borderRadius: 10, padding: "11px 16px", background: "#4580B8", color: "white", fontWeight: 650, cursor: "pointer" },
  stats: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 16, marginBottom: 22 },
  stat: { background: "white", border: "1px solid #E5EAF2", borderRadius: 14, padding: 19, boxShadow: "0 4px 15px #29364B08" },
  statLabel: { color: "#7D899D", fontSize: 13 },
  statValue: { display: "block", fontSize: 27, fontWeight: 750, marginTop: 8 },
  panel: { background: "white", border: "1px solid #E5EAF2", borderRadius: 15, overflow: "hidden" },
  toolbar: { padding: 17, borderBottom: "1px solid #EDF0F5", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" },
  search: { display: "flex", alignItems: "center", gap: 9, background: "#F6F8FC", border: "1px solid #E1E7F1", borderRadius: 10, padding: "0 12px", minWidth: 230, flex: 1 },
  input: { width: "100%", border: "1px solid #DDE4EF", borderRadius: 9, padding: "11px 12px", outlineColor: "#4580B8", background: "white", color: "#29364B" },
  tableWrap: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse", minWidth: 850 },
  th: { textAlign: "left", padding: "14px 16px", color: "#7D899D", background: "#FAFBFD", fontSize: 11, letterSpacing: ".06em", whiteSpace: "nowrap" },
  td: { padding: "15px 16px", borderTop: "1px solid #EDF0F5", fontSize: 13, verticalAlign: "middle" },
  badge: { display: "inline-block", padding: "5px 9px", borderRadius: 20, background: "#E8F6F0", color: "#16866A", fontSize: 11, fontWeight: 700 },
  overlay: { position: "fixed", inset: 0, zIndex: 100000, background: "#17243B80", display: "grid", placeItems: "center", padding: 16 },
  modal: { background: "white", borderRadius: 16, width: "min(680px,100%)", maxHeight: "90vh", overflowY: "auto", padding: 24, boxShadow: "0 20px 70px #17243B40" },
  formGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14 },
  field: { display: "grid", gap: 6, fontSize: 12, fontWeight: 650, color: "#59677D" },
};

export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(initialForm);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await catalogService.getOrganizations();
      setOrganizations(result.items || []);
    } catch (err) {
      setError(err.message || "Unable to load organizations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return organizations;
    return organizations.filter((org) =>
      [org.name, org.code, org.business_type, org.email, org.phone,
       org.city, org.state].some((value) => String(value || "").toLowerCase().includes(term))
    );
  }, [organizations, search]);

  const active = organizations.filter((org) => org.is_active).length;
  const inactive = organizations.length - active;

  const change = (key, value) => setForm((old) => ({ ...old, [key]: value }));

  async function submit(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) {
      setNotice("Business name and organization code are required.");
      return;
    }
    setSaving(true);
    setNotice("");
    try {
      await catalogService.createOrganization({
        ...form,
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
      });
      setShowForm(false);
      setForm(initialForm);
      setNotice("Organization created successfully.");
      await load();
    } catch (err) {
      setNotice(err.message || "Unable to create organization.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={styles.page}>
      <div style={styles.heading}>
        <div>
          <div style={{ color: "#6D62A8", fontSize: 11, fontWeight: 750, letterSpacing: ".12em", marginBottom: 7 }}>BUSINESS MANAGEMENT</div>
          <h1 style={styles.title}>Organizations</h1>
          <p style={styles.muted}>Manage business accounts, shop types and organization details.</p>
        </div>
        <button style={styles.button} onClick={() => { setForm(initialForm); setShowForm(true); }}>
          <Plus size={17} /> Add Organization
        </button>
      </div>

      {notice && (
        <div style={{ padding: 12, borderRadius: 9, background: "#EEEAF8", color: "#51468B", marginBottom: 16, fontSize: 13 }}>
          {notice}
          <button onClick={() => setNotice("")} style={{ float: "right", border: 0, background: "transparent", cursor: "pointer" }}><X size={15} /></button>
        </div>
      )}

      <div style={styles.stats}>
        <div style={styles.stat}><span style={styles.statLabel}>Total Organizations</span><strong style={styles.statValue}>{organizations.length}</strong><span style={styles.muted}>Registered businesses</span></div>
        <div style={styles.stat}><span style={styles.statLabel}>Active Organizations</span><strong style={styles.statValue}>{active}</strong><span style={styles.muted}>Currently enabled</span></div>
        <div style={styles.stat}><span style={styles.statLabel}>Inactive Organizations</span><strong style={styles.statValue}>{inactive}</strong><span style={styles.muted}>Currently disabled</span></div>
      </div>

      <div style={styles.panel}>
        <div style={styles.toolbar}>
          <div style={styles.search}>
            <Search size={17} color="#8994A8" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search business, code, type, city..." style={{ border: 0, outline: 0, background: "transparent", padding: "11px 0", width: "100%", color: "#29364B" }} />
          </div>
          <button onClick={load} style={{ ...styles.button, background: "#EEEAF8", color: "#51468B" }}><RefreshCw size={16} /> Refresh</button>
        </div>

        {loading ? (
          <div style={{ padding: 45, textAlign: "center", color: "#7D899D" }}>Loading organizations...</div>
        ) : error ? (
          <div style={{ padding: 35, textAlign: "center", color: "#C85C72" }}><AlertCircle size={22} /><p>{error}</p><button style={styles.button} onClick={load}>Retry</button></div>
        ) : (
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead><tr>
                {["BUSINESS", "BUSINESS TYPE", "ORG. CODE", "LOCATION", "EMAIL / PHONE", "STATUS"].map((heading) => <th key={heading} style={styles.th}>{heading}</th>)}
              </tr></thead>
              <tbody>
                {filtered.map((org) => (
                  <tr key={org.id}>
                    <td style={styles.td}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div style={{ width: 37, height: 37, borderRadius: 10, display: "grid", placeItems: "center", background: "#EEEAF8", color: "#6D62A8" }}><Store size={18} /></div>
                        <div><strong>{org.name}</strong><div style={{ color: "#8994A8", fontSize: 11, marginTop: 4 }}>ID: {org.id}</div></div>
                      </div>
                    </td>
                    <td style={styles.td}>{businessTypes.find(([value]) => value === org.business_type)?.[1] || org.business_type || "General"}</td>
                    <td style={styles.td}><strong>{org.code || "—"}</strong></td>
                    <td style={styles.td}><span style={{ display: "inline-flex", gap: 5, alignItems: "center" }}><MapPin size={13} color="#8994A8" />{[org.city, org.state].filter(Boolean).join(", ") || "—"}</span></td>
                    <td style={styles.td}><div style={{ display: "grid", gap: 5 }}>{org.email && <span style={{ display: "flex", gap: 5, alignItems: "center" }}><Mail size={12} />{org.email}</span>}{org.phone && <span style={{ display: "flex", gap: 5, alignItems: "center" }}><Phone size={12} />{org.phone}</span>}{!org.email && !org.phone && "—"}</div></td>
                    <td style={styles.td}><span style={{ ...styles.badge, ...(org.is_active ? {} : { background: "#FCECEF", color: "#C85C72" }) }}>{org.is_active ? "Active" : "Inactive"}</span></td>
                  </tr>
                ))}
                {!filtered.length && <tr><td colSpan="6" style={{ ...styles.td, textAlign: "center", padding: 35, color: "#8994A8" }}>No organizations found.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ padding: "13px 17px", borderTop: "1px solid #EDF0F5", color: "#8994A8", fontSize: 12 }}>
          Showing {filtered.length} of {organizations.length} organizations
        </div>
      </div>

      {showForm && (
        <div style={styles.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <div style={styles.modal}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <div><h2 style={{ margin: 0, fontSize: 21 }}>Create Organization</h2><p style={styles.muted}>Add a shop or business to STOCK-AURA.</p></div>
              <button onClick={() => setShowForm(false)} style={{ border: 0, background: "#F2F4F8", borderRadius: 8, padding: 8, cursor: "pointer" }}><X size={18} /></button>
            </div>
            <form onSubmit={submit}>
              <div style={styles.formGrid}>
                <label style={styles.field}>Business Name *<input required style={styles.input} value={form.name} onChange={(e) => change("name", e.target.value)} placeholder="e.g. Aarav Fashion Store" /></label>
                <label style={styles.field}>Organization Code *<input required style={styles.input} value={form.code} onChange={(e) => change("code", e.target.value)} placeholder="e.g. AFS001" /></label>
                <label style={styles.field}>Business Type<select style={styles.input} value={form.business_type} onChange={(e) => change("business_type", e.target.value)}>{businessTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                <label style={styles.field}>Email<input type="email" style={styles.input} value={form.email} onChange={(e) => change("email", e.target.value)} /></label>
                <label style={styles.field}>Phone<input style={styles.input} value={form.phone} onChange={(e) => change("phone", e.target.value)} /></label>
                <label style={styles.field}>Address<input style={styles.input} value={form.address} onChange={(e) => change("address", e.target.value)} /></label>
                <label style={styles.field}>City<input style={styles.input} value={form.city} onChange={(e) => change("city", e.target.value)} /></label>
                <label style={styles.field}>State<input style={styles.input} value={form.state} onChange={(e) => change("state", e.target.value)} /></label>
                <label style={styles.field}>Pincode<input style={styles.input} value={form.pincode} onChange={(e) => change("pincode", e.target.value)} /></label>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 23 }}>
                <button type="button" onClick={() => setShowForm(false)} style={{ ...styles.button, background: "#F0F2F7", color: "#59677D" }}>Cancel</button>
                <button type="submit" disabled={saving} style={{ ...styles.button, opacity: saving ? .65 : 1 }}>{saving ? "Saving..." : "Create Organization"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
'''
(org_dir / "OrganizationsPage.jsx").write_text(org_page, encoding="utf-8")
print("Created OrganizationsPage.jsx")

# 3. Connect the Organizations route to the new page
app_path = root / "App.jsx"
app = app_path.read_text(encoding="utf-8")

if 'from "./pages/organizations/OrganizationsPage"' not in app:
    marker = 'import { AuthProvider, useAuth } from "./context/AuthContext";'
    if marker not in app:
        raise SystemExit("Could not find AuthContext import in App.jsx")
    app = app.replace(
        marker,
        marker + '\nimport OrganizationsPage from "./pages/organizations/OrganizationsPage";',
        1
    )

old_route = '<Route path="/organizations" element={<ModulePage moduleKey="organizations" />} />'
new_route = '<Route path="/organizations" element={<OrganizationsPage />} />'
if old_route not in app:
    raise SystemExit("Could not find Organizations route to replace")
app = app.replace(old_route, new_route, 1)
app_path.write_text(app, encoding="utf-8")
print("Connected Organizations route to database page")

# 4. Render product emoji instead of generic package icon, if exact markup exists
catalog_path = root / "pages" / "catalog" / "CatalogPages.jsx"
catalog = catalog_path.read_text(encoding="utf-8")
old_icon = '<div className="catalog-row-icon">{isProducts ? <Package size={18} /> : <Tags size={18} />}</div>'
new_icon = '<div className="catalog-row-icon">{isProducts ? <span className="catalog-product-emoji">{item.emoji || "📦"}</span> : <Tags size={18} />}</div>'
if old_icon in catalog:
    catalog = catalog.replace(old_icon, new_icon, 1)
    catalog_path.write_text(catalog, encoding="utf-8")
    print("Updated product row to display database emoji")
else:
    print("Product icon markup differed; emoji row change skipped (no source code removed)")

print("\nFrontend source updates completed.")
