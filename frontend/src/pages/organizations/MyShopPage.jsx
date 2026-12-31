import { useCallback, useEffect, useState } from "react";
import {
  Store, Building2, MapPin, Mail, Phone, Hash,
  RefreshCw, Save, CheckCircle2, AlertCircle
} from "lucide-react";

const API_BASE =
  `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;

const initialForm = {
  name: "",
  business_type: "general",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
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
  page: { padding: 28, color: "#29364B", maxWidth: 1100, margin: "0 auto" },
  header: { marginBottom: 24 },
  eyebrow: { color: "#6D62A8", fontSize: 11, fontWeight: 750, letterSpacing: ".12em" },
  title: { margin: "8px 0 5px", fontSize: 27, fontWeight: 750 },
  muted: { color: "#7D899D", fontSize: 13 },
  card: { background: "#fff", border: "1px solid #E5EAF2", borderRadius: 16, padding: 23, marginBottom: 18, boxShadow: "0 4px 15px #29364B08" },
  cardTitle: { display: "flex", alignItems: "center", gap: 10, fontSize: 16, fontWeight: 750, margin: "0 0 20px" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 17 },
  field: { display: "grid", gap: 7, color: "#59677D", fontSize: 12, fontWeight: 650 },
  input: { width: "100%", boxSizing: "border-box", border: "1px solid #DDE4EF", borderRadius: 9, padding: "12px 13px", outlineColor: "#4580B8", background: "#fff", color: "#29364B", fontSize: 13 },
  readonly: { background: "#F4F6FB", color: "#7D899D", cursor: "not-allowed" },
  button: { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, border: 0, borderRadius: 10, padding: "11px 17px", background: "#4580B8", color: "#fff", fontWeight: 700, cursor: "pointer" },
  secondary: { background: "#EEEAF8", color: "#51468B" },
  notice: { padding: 13, borderRadius: 10, marginBottom: 17, fontSize: 13 },
};

export default function MyShopPage() {
  const [form, setForm] = useState(initialForm);
  const [organization, setOrganization] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const request = async (method = "GET", body) => {
    const token = localStorage.getItem("stockAuraToken");
    const response = await fetch(`${API_BASE}/organizations/my-shop`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.detail || `Request failed (${response.status})`);
    }
    return data;
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await request("GET");
      setOrganization(data);
      setForm({
        name: data.name || "",
        business_type: data.business_type || "general",
        email: data.email || "",
        phone: data.phone || "",
        address: data.address || "",
        city: data.city || "",
        state: data.state || "",
        pincode: data.pincode || "",
      });
    } catch (err) {
      setError(err.message || "Unable to load your shop profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const change = (key, value) => {
    setForm(previous => ({ ...previous, [key]: value }));
    setSuccess("");
  };

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const data = await request("PUT", {
        ...form,
        name: form.name.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        pincode: form.pincode.trim() || null,
      });

      setOrganization(data);
      setSuccess("Your shop profile has been updated successfully.");
    } catch (err) {
      setError(err.message || "Unable to save shop details.");
    } finally {
      setSaving(false);
    }
  }

  const field = (label, key, placeholder = "", icon = null) => (
    <label style={styles.field} key={key}>
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {icon}{label}
      </span>
      <input
        style={styles.input}
        value={form[key]}
        placeholder={placeholder}
        onChange={e => change(key, e.target.value)}
      />
    </label>
  );

  if (loading) {
    return <div style={{ padding: 50, textAlign: "center", color: "#7D899D" }}>Loading your shop profile...</div>;
  }

  if (!organization && error) {
    return (
      <div style={styles.page}>
        <div style={{ ...styles.notice, background: "#FCECEF", color: "#C85C72" }}>{error}</div>
        <button style={styles.button} onClick={load}><RefreshCw size={16} /> Retry</button>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <div style={styles.eyebrow}>BUSINESS PROFILE</div>
        <h1 style={styles.title}>My Shop</h1>
        <p style={styles.muted}>Manage your organization's business information and contact details.</p>
      </div>

      {error && <div style={{ ...styles.notice, background: "#FCECEF", color: "#C85C72", display: "flex", gap: 8 }}><AlertCircle size={17} />{error}</div>}
      {success && <div style={{ ...styles.notice, background: "#E8F6F0", color: "#16866A", display: "flex", gap: 8 }}><CheckCircle2 size={17} />{success}</div>}

      <div style={styles.card}>
        <div style={styles.cardTitle}>
          <Store size={20} color="#6D62A8" />
          Organization Overview
        </div>
        <div style={styles.grid}>
          <label style={styles.field}>
            Organization Code
            <input style={{ ...styles.input, ...styles.readonly }} value={organization?.code || ""} readOnly />
          </label>
          <label style={styles.field}>
            Organization ID
            <input style={{ ...styles.input, ...styles.readonly }} value={organization?.id || ""} readOnly />
          </label>
          <label style={styles.field}>
            Account Status
            <input style={{ ...styles.input, ...styles.readonly }} value={organization?.is_active ? "Active" : "Inactive"} readOnly />
          </label>
          <label style={styles.field}>
            Created On
            <input style={{ ...styles.input, ...styles.readonly }} value={organization?.created_at ? new Date(organization.created_at).toLocaleDateString() : "?"} readOnly />
          </label>
        </div>
        <p style={{ ...styles.muted, marginTop: 15, marginBottom: 0 }}>Organization code and account status are managed by the Super Admin.</p>
      </div>

      <form onSubmit={save}>
        <div style={styles.card}>
          <div style={styles.cardTitle}>
            <Building2 size={20} color="#6D62A8" />
            Business Details
          </div>
          <div style={styles.grid}>
            <label style={styles.field}>
              Business Name *
              <input required minLength={2} maxLength={150} style={styles.input} value={form.name} onChange={e => change("name", e.target.value)} />
            </label>
            <label style={styles.field}>
              Business Type
              <select style={styles.input} value={form.business_type} onChange={e => change("business_type", e.target.value)}>
                {businessTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div style={styles.card}>
          <div style={styles.cardTitle}>
            <Phone size={20} color="#6D62A8" />
            Contact Information
          </div>
          <div style={styles.grid}>
            {field("Business Email", "email", "business@example.com", <Mail size={14} />)}
            {field("Phone Number", "phone", "+91...", <Phone size={14} />)}
          </div>
        </div>

        <div style={styles.card}>
          <div style={styles.cardTitle}>
            <MapPin size={20} color="#6D62A8" />
            Business Address
          </div>
          <div style={styles.grid}>
            {field("Street Address", "address", "Shop / street / building")}
            {field("City", "city", "City")}
            {field("State", "state", "State")}
            {field("Pincode", "pincode", "Postal code")}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
          <button type="button" style={{ ...styles.button, ...styles.secondary }} onClick={load} disabled={saving}>
            <RefreshCw size={16} /> Reset
          </button>
          <button type="submit" style={{ ...styles.button, opacity: saving ? .65 : 1 }} disabled={saving}>
            <Save size={16} /> {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
