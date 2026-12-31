import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2, Search, RefreshCw, Plus, X, Store,
  AlertCircle, MapPin, Mail, Phone, ArrowLeft, Pencil,
  Users, Package, ShoppingCart, Truck, UserRound,
  BarChart3, ShieldCheck, UserCheck, UserX, LoaderCircle,
  Power, Layers3, ClipboardList
} from "lucide-react";
import { catalogService } from "../../services/catalogService";
import { useNotifications } from "../../context/NotificationContext";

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
  button: { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, border: 0, borderRadius: 10, padding: "11px 16px", background: "#4580B8", color: "white", fontWeight: 650, cursor: "pointer" },
  secondary: { background: "#EEEAF8", color: "#51468B" },
  danger: { background: "#FCECEF", color: "#C85C72" },
  stats: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 16, marginBottom: 22 },
  stat: { background: "white", border: "1px solid #E5EAF2", borderRadius: 14, padding: 19, boxShadow: "0 4px 15px #29364B08" },
  statLabel: { color: "#7D899D", fontSize: 13 },
  statValue: { display: "block", fontSize: 27, fontWeight: 750, marginTop: 8 },
  panel: { background: "white", border: "1px solid #E5EAF2", borderRadius: 15, overflow: "hidden" },
  toolbar: { padding: 17, borderBottom: "1px solid #EDF0F5", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" },
  search: { display: "flex", alignItems: "center", gap: 9, background: "#F6F8FC", border: "1px solid #E1E7F1", borderRadius: 10, padding: "0 12px", minWidth: 230, flex: 1 },
  input: { width: "100%", border: "1px solid #DDE4EF", borderRadius: 9, padding: "11px 12px", outlineColor: "#4580B8", background: "white", color: "#29364B", boxSizing: "border-box" },
  tableWrap: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse", minWidth: 850 },
  th: { textAlign: "left", padding: "14px 16px", color: "#7D899D", background: "#FAFBFD", fontSize: 11, letterSpacing: ".06em", whiteSpace: "nowrap" },
  td: { padding: "15px 16px", borderTop: "1px solid #EDF0F5", fontSize: 13, verticalAlign: "middle" },
  badge: { display: "inline-block", padding: "5px 9px", borderRadius: 20, background: "#E8F6F0", color: "#16866A", fontSize: 11, fontWeight: 700 },
  overlay: { position: "fixed", inset: 0, zIndex: 100000, background: "#17243B80", display: "grid", placeItems: "center", padding: 16 },
  modal: { background: "white", borderRadius: 16, width: "min(680px,100%)", maxHeight: "90vh", overflowY: "auto", padding: 24, boxShadow: "0 20px 70px #17243B40" },
  formGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14 },
  field: { display: "grid", gap: 6, fontSize: 12, fontWeight: 650, color: "#59677D" },
  profileHero: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", padding: 22, background: "linear-gradient(120deg,#F0EDFA,#F3F7FC)", borderRadius: 15, marginBottom: 20 },
  profileIcon: { width: 58, height: 58, borderRadius: 15, display: "grid", placeItems: "center", background: "#E2DCF4", color: "#6D62A8" },
  profileGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(155px,1fr))", gap: 13, marginBottom: 20 },
  profileStat: { background: "white", border: "1px solid #E5EAF2", borderRadius: 13, padding: 16 },
  section: { background: "white", border: "1px solid #E5EAF2", borderRadius: 15, padding: 20, marginBottom: 18 },
  detailGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 18 },
  detailItem: { display: "grid", gap: 5, fontSize: 13, overflowWrap: "anywhere" },
  accountRow: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "13px 0", borderTop: "1px solid #EDF0F5" },
};

const metricCards = [
  ["total_admins", "Total Accounts", Users],
  ["active_admins", "Active Accounts", UserCheck],
  ["inactive_admins", "Inactive Accounts", UserX],
  ["organization_admins", "Organization Admins", ShieldCheck],
  ["sales_counters", "Sales Counters", ShoppingCart],
  ["categories", "Categories", Layers3],
  ["products", "Products", Package],
  ["active_products", "Active Products", Package],
  ["low_stock_products", "Low Stock", AlertCircle],
  ["out_of_stock_products", "Out of Stock", AlertCircle],
  ["customers", "Customers", UserRound],
  ["active_customers", "Active Customers", UserCheck],
  ["suppliers", "Suppliers", Truck],
  ["active_suppliers", "Active Suppliers", UserCheck],
  ["sales", "Sales", BarChart3],
  ["purchases", "Purchases", ClipboardList],
];

export default function OrganizationsPage() {
  const { confirm, notify } = useNotifications();
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [statusUpdating, setStatusUpdating] = useState(false);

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
    return organizations.filter(org =>
      [org.name, org.code, org.business_type, org.email, org.phone, org.city, org.state]
        .some(value => String(value || "").toLowerCase().includes(term))
    );
  }, [organizations, search]);

  const active = organizations.filter(org => org.is_active).length;
  const inactive = organizations.length - active;

  const change = (key, value) => setForm(old => ({ ...old, [key]: value }));

  async function openProfile(id) {
    setSelectedProfile(null);
    setProfileError("");
    setProfileLoading(true);
    try {
      const result = await catalogService.getOrganizationProfile(id);
      setSelectedProfile(result);
    } catch (err) {
      setProfileError(err.message || "Unable to load organization profile.");
    } finally {
      setProfileLoading(false);
    }
  }

  function openCreate() {
    setEditingId(null);
    setForm(initialForm);
    setShowForm(true);
  }

  function openEdit(org) {
    setEditingId(org.id);
    setForm({
      name: org.name || "",
      code: org.code || "",
      business_type: org.business_type || "general",
      email: org.email || "",
      phone: org.phone || "",
      address: org.address || "",
      city: org.city || "",
      state: org.state || "",
      pincode: org.pincode || "",
    });
    setShowForm(true);
  }

  async function submit(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) {
      notify.warning("Business name and organization code are required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        pincode: form.pincode.trim() || null,
      };

      if (editingId) {
        await catalogService.updateOrganization(editingId, payload);
        notify.success("Organization updated successfully.");
        if (selectedProfile?.organization?.id === editingId) {
          await openProfile(editingId);
        }
      } else {
        await catalogService.createOrganization(payload);
        notify.success("Organization created successfully.");
      }

      setShowForm(false);
      setForm(initialForm);
      setEditingId(null);
      await load();
    } catch (err) {
      notify.error(err.message || "Unable to save organization.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleOrganizationStatus() {
    const org = selectedProfile?.organization;
    if (!org) return;

    if (!org.is_active) {
      notify.info("This organization is already inactive. Reactivation is not available through this action.");
      return;
    }

    const accepted = await confirm({
      title: "Deactivate organization?",
      message: `Deactivate ${org.name}? Its users will no longer be able to access this organization.`,
      confirmText: "Deactivate organization",
      tone: "danger",
    });
    if (!accepted) return;

    setStatusUpdating(true);
    try {
      await catalogService.deactivateOrganization(org.id);
      notify.success("Organization deactivated successfully.");
      await openProfile(org.id);
      await load();
    } catch (err) {
      notify.error(err.message || "Unable to deactivate organization.");
    } finally {
      setStatusUpdating(false);
    }
  }

  const organization = selectedProfile?.organization;
  const stats = selectedProfile?.stats || {};
  const accounts = selectedProfile?.admins || [];

  if (profileLoading && !selectedProfile) {
    return <div style={styles.page}><div style={styles.profileHero}>Loading organization profile...</div></div>;
  }

  if (selectedProfile) {
    return (
      <div style={styles.page}>
        <div style={styles.heading}>
          <div>
            <button style={{ ...styles.button, ...styles.secondary, marginBottom: 14 }} onClick={() => setSelectedProfile(null)}>
              <ArrowLeft size={16}/> Back to Organizations
            </button>
            <div style={{ color: "#6D62A8", fontSize: 11, fontWeight: 750, letterSpacing: ".12em", marginBottom: 7 }}>ORGANIZATION PROFILE</div>
            <h1 style={styles.title}>{organization?.name}</h1>
            <p style={styles.muted}>Business information, assigned accounts and live operational statistics.</p>
          </div>
          <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
            <button style={{ ...styles.button, ...styles.secondary }} onClick={() => openProfile(organization.id)} disabled={profileLoading}>
              <RefreshCw size={16}/> Refresh
            </button>
            <button style={styles.button} onClick={() => openEdit(organization)}>
              <Pencil size={16}/> Edit Organization
            </button>
            <button style={{ ...styles.button, ...styles.danger }} onClick={toggleOrganizationStatus} disabled={statusUpdating || !organization?.is_active}>
              {statusUpdating ? <LoaderCircle size={16}/> : <Power size={16}/>}
              {organization?.is_active ? "Deactivate" : "Inactive"}
            </button>
          </div>
        </div>

        {profileError && <div style={{ ...styles.section, color: "#C85C72" }}>{profileError}</div>}

        <div style={styles.profileHero}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={styles.profileIcon}><Store size={29}/></div>
            <div>
              <h2 style={{ margin: 0, fontSize: 21 }}>{organization?.name}</h2>
              <p style={styles.muted}>{organization?.code} ? {businessTypes.find(([v]) => v === organization?.business_type)?.[1] || organization?.business_type || "General Retail"}</p>
              <span style={{ ...styles.badge, ...(organization?.is_active ? {} : { background: "#FCECEF", color: "#C85C72" }) }}>
                {organization?.is_active ? "Active Organization" : "Inactive Organization"}
              </span>
            </div>
          </div>
          <div style={{ color: "#7D899D", fontSize: 12 }}>
            Organization ID: <strong style={{ color: "#29364B" }}>{organization?.id}</strong>
          </div>
        </div>

        <h2 style={{ fontSize: 17, margin: "0 0 13px" }}>Operational Overview</h2>
        <div style={styles.profileGrid}>
          {metricCards.map(([key, label, Icon]) => (
            <div key={key} style={styles.profileStat}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "#7D899D" }}>
                <span style={{ fontSize: 12 }}>{label}</span><Icon size={18} color="#6D62A8"/>
              </div>
              <strong style={{ display: "block", fontSize: 25, marginTop: 9 }}>{Number(stats[key] || 0).toLocaleString("en-IN")}</strong>
            </div>
          ))}
        </div>

        <section style={styles.section}>
          <h2 style={{ margin: "0 0 18px", fontSize: 17 }}>Business Details</h2>
          <div style={styles.detailGrid}>
            <div style={styles.detailItem}><span style={styles.muted}>Business Name</span><strong>{organization?.name || "?"}</strong></div>
            <div style={styles.detailItem}><span style={styles.muted}>Organization Code</span><strong>{organization?.code || "?"}</strong></div>
            <div style={styles.detailItem}><span style={styles.muted}>Business Type</span><strong>{businessTypes.find(([v]) => v === organization?.business_type)?.[1] || organization?.business_type || "?"}</strong></div>
            <div style={styles.detailItem}><span style={styles.muted}>Email</span><strong>{organization?.email || "Not provided"}</strong></div>
            <div style={styles.detailItem}><span style={styles.muted}>Phone</span><strong>{organization?.phone || "Not provided"}</strong></div>
            <div style={styles.detailItem}><span style={styles.muted}>Address</span><strong>{[organization?.address, organization?.city, organization?.state, organization?.pincode].filter(Boolean).join(", ") || "Not provided"}</strong></div>
          </div>
        </section>

        <section style={styles.section}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
            <div><h2 style={{ margin: 0, fontSize: 17 }}>Assigned Accounts</h2><p style={styles.muted}>{accounts.length} account(s) assigned to this organization.</p></div>
            <span style={styles.badge}>{stats.organization_admins || 0} Organization Admins</span>
          </div>
          {accounts.length ? accounts.map(account => (
            <div key={account.id} style={styles.accountRow}>
              <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <div style={{ width: 37, height: 37, borderRadius: 11, background: "#EEEAF8", color: "#6D62A8", display: "grid", placeItems: "center", fontWeight: 750 }}>
                  {account.full_name?.charAt(0)?.toUpperCase() || "U"}
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: 13 }}>{account.full_name}</strong>
                  <span style={{ color: "#7D899D", fontSize: 12 }}>{account.email}</span>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <span style={{ fontSize: 11, color: "#6D62A8", background: "#EEEAF8", padding: "5px 8px", borderRadius: 20 }}>
                  {account.role_name === "organization_admin" ? "Organization Admin" : "Sales Counter"}
                </span>
                <span style={{ ...styles.badge, ...(account.is_active ? {} : { background: "#FCECEF", color: "#C85C72" }) }}>
                  {account.is_active ? "Active" : "Inactive"}
                </span>
              </div>
            </div>
          )) : <p style={styles.muted}>No accounts are assigned to this organization.</p>}
        </section>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <div style={styles.heading}>
        <div>
          <div style={{ color: "#6D62A8", fontSize: 11, fontWeight: 750, letterSpacing: ".12em", marginBottom: 7 }}>BUSINESS MANAGEMENT</div>
          <h1 style={styles.title}>Organizations</h1>
          <p style={styles.muted}>Manage business accounts, shop types and organization details.</p>
        </div>
        <button style={styles.button} onClick={openCreate}><Plus size={17}/> Add Organization</button>
      </div>

      <div style={styles.stats}>
        <div style={styles.stat}><span style={styles.statLabel}>Total Organizations</span><strong style={styles.statValue}>{organizations.length}</strong><span style={styles.muted}>Registered businesses</span></div>
        <div style={styles.stat}><span style={styles.statLabel}>Active Organizations</span><strong style={styles.statValue}>{active}</strong><span style={styles.muted}>Currently enabled</span></div>
        <div style={styles.stat}><span style={styles.statLabel}>Inactive Organizations</span><strong style={styles.statValue}>{inactive}</strong><span style={styles.muted}>Currently disabled</span></div>
      </div>

      <div style={styles.panel}>
        <div style={styles.toolbar}>
          <div style={styles.search}>
            <Search size={17} color="#8994A8"/>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search business, code, type, city..." style={{ border: 0, outline: 0, background: "transparent", padding: "11px 0", width: "100%", color: "#29364B" }}/>
          </div>
          <button onClick={load} style={{ ...styles.button, ...styles.secondary }}><RefreshCw size={16}/> Refresh</button>
        </div>

        {loading ? (
          <div style={{ padding: 45, textAlign: "center", color: "#7D899D" }}>Loading organizations...</div>
        ) : error ? (
          <div style={{ padding: 35, textAlign: "center", color: "#C85C72" }}><AlertCircle size={22}/><p>{error}</p><button style={styles.button} onClick={load}>Retry</button></div>
        ) : (
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead><tr>
                {["BUSINESS", "BUSINESS TYPE", "ORG. CODE", "LOCATION", "EMAIL / PHONE", "STATUS", "ACTION"].map(heading => <th key={heading} style={styles.th}>{heading}</th>)}
              </tr></thead>
              <tbody>
                {filtered.map(org => (
                  <tr key={org.id}>
                    <td style={styles.td}>
                      <button onClick={() => openProfile(org.id)} style={{ display: "flex", alignItems: "center", gap: 10, border: 0, background: "transparent", padding: 0, color: "#29364B", textAlign: "left", cursor: "pointer" }}>
                        <div style={{ width: 37, height: 37, borderRadius: 10, display: "grid", placeItems: "center", background: "#EEEAF8", color: "#6D62A8" }}><Store size={18}/></div>
                        <div><strong>{org.name}</strong><div style={{ color: "#8994A8", fontSize: 11, marginTop: 4 }}>ID: {org.id} ? View profile</div></div>
                      </button>
                    </td>
                    <td style={styles.td}>{businessTypes.find(([value]) => value === org.business_type)?.[1] || org.business_type || "General"}</td>
                    <td style={styles.td}><strong>{org.code || "?"}</strong></td>
                    <td style={styles.td}><span style={{ display: "inline-flex", gap: 5, alignItems: "center" }}><MapPin size={13} color="#8994A8"/>{[org.city, org.state].filter(Boolean).join(", ") || "?"}</span></td>
                    <td style={styles.td}><div style={{ display: "grid", gap: 5 }}>{org.email && <span style={{ display: "flex", gap: 5, alignItems: "center" }}><Mail size={12}/>{org.email}</span>}{org.phone && <span style={{ display: "flex", gap: 5, alignItems: "center" }}><Phone size={12}/>{org.phone}</span>}{!org.email && !org.phone && "?"}</div></td>
                    <td style={styles.td}><span style={{ ...styles.badge, ...(org.is_active ? {} : { background: "#FCECEF", color: "#C85C72" }) }}>{org.is_active ? "Active" : "Inactive"}</span></td>
                    <td style={styles.td}><button style={{ ...styles.button, ...styles.secondary, padding: "7px 10px" }} onClick={() => openProfile(org.id)}>View <ArrowLeft size={13} style={{ transform: "rotate(180deg)" }}/></button></td>
                  </tr>
                ))}
                {!filtered.length && <tr><td colSpan="7" style={{ ...styles.td, textAlign: "center", padding: 35, color: "#8994A8" }}>No organizations found.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ padding: "13px 17px", borderTop: "1px solid #EDF0F5", color: "#8994A8", fontSize: 12 }}>
          Showing {filtered.length} of {organizations.length} organizations
        </div>
      </div>

      {showForm && (
        <div style={styles.overlay} onMouseDown={e => { if (e.target === e.currentTarget && !saving) setShowForm(false); }}>
          <div style={styles.modal}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <div><h2 style={{ margin: 0, fontSize: 21 }}>{editingId ? "Edit Organization" : "Create Organization"}</h2><p style={styles.muted}>{editingId ? "Update business information." : "Add a shop or business to STOCK-AURA."}</p></div>
              <button disabled={saving} onClick={() => setShowForm(false)} style={{ border: 0, background: "#F2F4F8", borderRadius: 8, padding: 8, cursor: "pointer" }}><X size={18}/></button>
            </div>
            <form onSubmit={submit}>
              <div style={styles.formGrid}>
                <label style={styles.field}>Business Name *<input required style={styles.input} value={form.name} onChange={e => change("name", e.target.value)} placeholder="e.g. Aarav Fashion Store"/></label>
                <label style={styles.field}>Organization Code *<input required style={styles.input} value={form.code} onChange={e => change("code", e.target.value)} placeholder="e.g. AFS001"/></label>
                <label style={styles.field}>Business Type<select style={styles.input} value={form.business_type} onChange={e => change("business_type", e.target.value)}>{businessTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                <label style={styles.field}>Email<input type="email" style={styles.input} value={form.email} onChange={e => change("email", e.target.value)}/></label>
                <label style={styles.field}>Phone<input style={styles.input} value={form.phone} onChange={e => change("phone", e.target.value)}/></label>
                <label style={styles.field}>Address<input style={styles.input} value={form.address} onChange={e => change("address", e.target.value)}/></label>
                <label style={styles.field}>City<input style={styles.input} value={form.city} onChange={e => change("city", e.target.value)}/></label>
                <label style={styles.field}>State<input style={styles.input} value={form.state} onChange={e => change("state", e.target.value)}/></label>
                <label style={styles.field}>Pincode<input style={styles.input} value={form.pincode} onChange={e => change("pincode", e.target.value)}/></label>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 23 }}>
                <button type="button" disabled={saving} onClick={() => setShowForm(false)} style={{ ...styles.button, ...styles.secondary }}>Cancel</button>
                <button type="submit" disabled={saving} style={{ ...styles.button, opacity: saving ? .65 : 1 }}>
                  {saving ? <><LoaderCircle size={16}/> Saving...</> : editingId ? "Save Changes" : "Create Organization"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
