import { useCallback, useEffect, useState } from "react";
import {
  Users, UserPlus, RefreshCw, Search, UserCheck, UserX,
  X, LoaderCircle, Pencil, KeyRound, ShieldCheck, ShoppingBag, Package, IndianRupee
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import "./TeamManagement.css";

const API = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;

async function request(path, token, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.detail || `Request failed (${response.status})`);
  return data;
}

const blank = { full_name: "", email: "", phone: "", password: "" };

export default function TeamManagement() {
  const { confirm, notify } = useNotifications();
  const { token, user } = useAuth();
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(null);
  const [modal, setModal] = useState("");
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [detailMember, setDetailMember] = useState(null);
  const [activity, setActivity] = useState(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityStart, setActivityStart] = useState(new Date().toLocaleDateString("en-CA"));
  const [activityEnd, setActivityEnd] = useState(new Date().toLocaleDateString("en-CA"));

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await request("/auth/team", token);
      setMembers(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadMembers(); }, [loadMembers]);

  const loadActivity = async (member, start = activityStart, end = activityEnd) => {
    setActivityLoading(true);
    setError("");
    try {
      const data = await request(
        `/sales/counters/${member.id}/activity?start_date=${start}&end_date=${end}&page=1&limit=100`,
        token
      );
      setActivity(data);
      setDetailMember(member);
      setActivityStart(start);
      setActivityEnd(end);
    } catch (e) {
      setError(e.message);
      notify.error(e.message);
    } finally {
      setActivityLoading(false);
    }
  };

  const datePreset = (preset) => {
    const end = new Date();
    const start = new Date(end);
    if (preset === "yesterday") start.setDate(start.getDate() - 1);
    if (preset === "last7") start.setDate(start.getDate() - 6);
    if (preset === "month") start.setDate(1);
    const toDate = d => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };
    loadActivity(detailMember, toDate(start), toDate(preset === "yesterday" ? start : end));
  };

  const money = value => `?${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  const openCreate = () => {
    setSelected(null);
    setForm(blank);
    setError("");
    setModal("create");
  };

  const openEdit = member => {
    setSelected(member);
    setForm({
      full_name: member.full_name || "",
      password: "",
    });
    setError("");
    setModal("edit");
  };

  const openPassword = member => {
    setSelected(member);
    setForm({ ...blank, password: "" });
    setError("");
    setModal("password");
  };

  const submit = async e => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      if (modal === "create") {
        const created = await request("/auth/team", token, {
          method: "POST",
          body: JSON.stringify({
            full_name: form.full_name.trim(),
            email: form.email.trim().toLowerCase(),
            phone: form.phone.trim() || null,
          }),
        });
        const message = `Verification email sent to ${created.email}. The Sales Counter user must verify the email and set a password before the account is activated.`;
        setSuccess(message);
        notify.success(message);
      } else if (modal === "edit") {
        await request(`/auth/team/${selected.id}`, token, {
          method: "PUT",
          body: JSON.stringify({
            full_name: form.full_name.trim(),
          }),
        });
        setSuccess("Sales Counter details updated.");
        notify.success("Sales Counter details updated.");
      } else if (modal === "password") {
        await request(`/auth/team/${selected.id}/password`, token, {
          method: "PATCH",
          body: JSON.stringify({ password: form.password }),
        });
        setSuccess("Password reset successfully.");
        notify.success("Password reset successfully.");
      }
      setModal("");
      await loadMembers();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async member => {
    const next = !member.is_active;
    const accepted = await confirm({
      title: `${next ? "Activate" : "Deactivate"} sales counter?`,
      message: `${next ? "Activate" : "Deactivate"} ${member.full_name}?`,
      confirmText: next ? "Activate" : "Deactivate",
      tone: next ? "primary" : "danger"
    });
    if (!accepted) return;
    setUpdating(member.id);
    setError("");
    setSuccess("");
    try {
      await request(`/auth/team/${member.id}/status`, token, {
        method: "PATCH",
        body: JSON.stringify({ is_active: next }),
      });
      setSuccess(`${member.full_name} ${next ? "activated" : "deactivated"}.`);
      notify.success(`${member.full_name} ${next ? "activated" : "deactivated"}.`);
      await loadMembers();
    } catch (e) {
      setError(e.message);
    } finally {
      setUpdating(null);
    }
  };

  const filtered = members.filter(m =>
    `${m.full_name} ${m.email} ${m.phone || ""}`.toLowerCase().includes(search.toLowerCase())
  );
  const active = members.filter(m => m.is_active).length;

  if (user?.role_name !== "organization_admin") {
    return <div className="tm-panel">You are not authorized to manage this team.</div>;
  }

  if (detailMember) {
    const summary = activity?.summary || {};
    return (
      <div className="tm-page tm-activity-page">
        <header className="tm-heading">
          <div>
            <span className="tm-eyebrow">SALES COUNTER / PURCHASE ACTIVITY</span>
            <h1>{detailMember.full_name}</h1>
            <p>Counter ID: <strong>{detailMember.login_id || "Not available"}</strong></p>
          </div>
          <button className="tm-btn tm-secondary" onClick={() => { setDetailMember(null); setActivity(null); }}>
            <Users size={16}/> Back to Sales Counters
          </button>
        </header>

        <section className="tm-activity-filters">
          <button onClick={() => datePreset("today")}>Today</button>
          <button onClick={() => datePreset("yesterday")}>Yesterday</button>
          <button onClick={() => datePreset("last7")}>Last 7 days</button>
          <button onClick={() => datePreset("month")}>This month</button>
          <label>From <input type="date" value={activityStart} onChange={e => loadActivity(detailMember, e.target.value, activityEnd)} /></label>
          <label>To <input type="date" value={activityEnd} onChange={e => loadActivity(detailMember, activityStart, e.target.value)} /></label>
        </section>

        {activityLoading ? <div className="tm-panel tm-empty">Loading purchase activity...</div> : <>
          <section className="tm-stats tm-activity-stats">
            <article className="tm-stat"><span className="tm-stat-icon"><ShoppingBag size={21}/></span><div><small>Total Bills</small><strong>{summary.total_bills || 0}</strong></div></article>
            <article className="tm-stat"><span className="tm-stat-icon tm-green"><Users size={21}/></span><div><small>Customers Purchased</small><strong>{summary.customers_purchased || 0}</strong></div></article>
            <article className="tm-stat"><span className="tm-stat-icon"><Package size={21}/></span><div><small>Items Sold</small><strong>{summary.total_items || 0}</strong></div></article>
            <article className="tm-stat"><span className="tm-stat-icon tm-green"><IndianRupee size={21}/></span><div><small>Total Revenue</small><strong>{money(summary.total_revenue)}</strong></div></article>
            <article className="tm-stat"><span className="tm-stat-icon"><IndianRupee size={21}/></span><div><small>Average Bill</small><strong>{money(summary.average_bill_value)}</strong></div></article>
          </section>

          <section className="tm-panel">
            <div className="tm-panel-head"><div><h2>Purchase History</h2><p>Completed invoices created by this Sales Counter.</p></div></div>
            {!activity?.invoices?.length ? <div className="tm-empty">No completed purchases found for this date range.</div> :
              <div className="tm-invoice-list">
                {activity.invoices.map(invoice => (
                  <details className="tm-invoice" key={invoice.id}>
                    <summary>
                      <div><strong>{invoice.invoice_number}</strong><small>{invoice.customer_name} {invoice.customer_phone ? `? ${invoice.customer_phone}` : ""}</small></div>
                      <div><strong>{money(invoice.total_amount)}</strong><small>{invoice.created_at ? new Date(invoice.created_at).toLocaleString("en-IN") : ""}</small></div>
                      <span className={`tm-status ${invoice.payment_status === "paid" ? "active" : "inactive"}`}>{invoice.payment_status}</span>
                    </summary>
                    <div className="tm-invoice-content">
                      <div className="tm-invoice-meta">
                        <span>Payment: <b>{invoice.payment_method || "Not specified"}</b></span>
                        <span>Subtotal: <b>{money(invoice.subtotal)}</b></span>
                        <span>Tax: <b>{money(invoice.tax_amount)}</b></span>
                        <span>Discount: <b>{money(invoice.discount_amount)}</b></span>
                        <span>Total: <b>{money(invoice.total_amount)}</b></span>
                      </div>
                      <div className="tm-table-wrap">
                        <table className="tm-table">
                          <thead><tr><th>PRODUCT</th><th>SKU</th><th>QUANTITY</th><th>UNIT PRICE</th><th>TAX</th><th>LINE TOTAL</th></tr></thead>
                          <tbody>{invoice.items.map((item, index) => (
                            <tr key={`${invoice.id}-${index}`}>
                              <td>{item.product_name}</td><td>{item.sku || "?"}</td><td>{item.quantity}</td>
                              <td>{money(item.unit_price)}</td><td>{item.tax_rate}%</td><td>{money(item.line_total)}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    </div>
                  </details>
                ))}
              </div>
            }
          </section>
        </>}
      </div>
    );
  }

  return (
    <div className="tm-page">
      <header className="tm-heading">
        <div>
          <span className="tm-eyebrow">SHOP STAFF</span>
          <h1>Sales Counter Management</h1>
          <p>Create and manage Sales Counter accounts for your organization.</p>
        </div>
        <div className="tm-actions">
          <button className="tm-btn tm-secondary" onClick={loadMembers}>
            <RefreshCw size={16}/> Refresh
          </button>
          <button className="tm-btn tm-primary" onClick={openCreate}>
            <UserPlus size={17}/> Add Sales Counter
          </button>
        </div>
      </header>

      {error && !modal && <div className="tm-alert tm-error">{error}</div>}
      {success && <div className="tm-alert tm-success">{success}</div>}

      <section className="tm-stats">
        <article className="tm-stat">
          <span className="tm-stat-icon"><Users size={21}/></span>
          <div><small>Total Sales Counter Accounts</small><strong>{members.length}</strong></div>
        </article>
        <article className="tm-stat">
          <span className="tm-stat-icon tm-green"><UserCheck size={21}/></span>
          <div><small>Active Accounts</small><strong>{active}</strong></div>
        </article>
        <article className="tm-stat">
          <span className="tm-stat-icon tm-red"><UserX size={21}/></span>
          <div><small>Inactive Accounts</small><strong>{members.length - active}</strong></div>
        </article>
      </section>

      <section className="tm-panel">
        <div className="tm-panel-head">
          <div><h2>Your Sales Counter Accounts</h2><p>Only staff assigned to your organization are shown.</p></div>
          <label className="tm-search"><Search size={17}/>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search sales counter accounts..."/>
          </label>
        </div>

        <div className="tm-table-wrap">
          <table className="tm-table">
            <thead><tr><th>SALES COUNTER</th><th>COUNTER ID</th><th>STATUS</th><th>VERIFICATION</th><th>ACTIONS</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="5" className="tm-empty"><LoaderCircle className="tm-spin" size={19}/> Loading team...</td></tr>
              : filtered.length === 0 ? <tr><td colSpan="5" className="tm-empty">No sales counter accounts found. Add your first Sales Counter account.</td></tr>
              : filtered.map(member => (
                <tr key={member.id}>
                  <td><div className="tm-person">
                    <span className="tm-avatar">{member.full_name?.charAt(0)?.toUpperCase() || "U"}</span>
                    <span><button type="button" className="tm-member-link" onClick={() => loadActivity(member)}>{member.full_name}</button></span>
                  </div></td>
                  <td><strong>{member.login_id || "?"}</strong></td>
                  <td><span className={`tm-status ${member.is_active ? "active" : "inactive"}`}>{member.is_active ? "Active" : "Inactive"}</span></td>
                  <td>{member.is_verified ? "Verified" : "Unverified"}</td>
                  <td><div className="tm-row-actions">
                    <button title="Edit details" onClick={() => openEdit(member)}><Pencil size={15}/></button>
                    <button title="Reset password" onClick={() => openPassword(member)}><KeyRound size={15}/></button>
                    <button title={member.is_active ? "Deactivate" : "Activate"} className={member.is_active ? "tm-danger" : "tm-activate"}
                      disabled={updating === member.id} onClick={() => toggleStatus(member)}>
                      {updating === member.id ? <LoaderCircle className="tm-spin" size={15}/> : member.is_active ? <UserX size={15}/> : <UserCheck size={15}/>}
                    </button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {modal && <div className="tm-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !saving) setModal(""); }}>
        <section className="tm-modal">
          <div className="tm-modal-head">
            <div>
              <span className="tm-eyebrow">{modal === "create" ? "NEW STAFF ACCOUNT" : modal === "edit" ? "UPDATE STAFF" : "ACCOUNT SECURITY"}</span>
              <h2>{modal === "create" ? "Add Sales Counter" : modal === "edit" ? "Edit Sales Counter" : "Reset Password"}</h2>
              <p>{modal === "password" ? `Set a new password for ${selected?.full_name}.` : "Manage a Sales Counter account in your shop."}</p>
            </div>
            <button className="tm-close" onClick={() => setModal("")} disabled={saving}><X size={19}/></button>
          </div>
          <form className="tm-form" onSubmit={submit}>
            {modal !== "password" && <>
              <label>Full name<input value={form.full_name} onChange={e => setForm({...form, full_name:e.target.value})} minLength="2" maxLength="150" required/></label>
              {modal === "create" && <>
                <label>Email address
                  <input type="email" value={form.email}
                    onChange={e => setForm({...form, email:e.target.value})}
                    placeholder="staff@example.com" maxLength="255" required/>
                </label>
                <label>Phone number
                  <input type="tel" value={form.phone}
                    onChange={e => setForm({...form, phone:e.target.value})}
                    placeholder="Optional phone number" maxLength="30"/>
                </label>
                <p className="tm-note">
                  A verification email and secure registration link will be sent.
                  The staff member verifies the email and creates their own password.
                  A unique Counter ID is generated after registration.
                </p>
              </>}
            </>}
            {modal === "password" && <label>New password
              <input type="password" value={form.password} onChange={e => setForm({...form, password:e.target.value})} minLength="12" maxLength="128" autoComplete="new-password" placeholder="At least 12 characters" required/>
            </label>}
            <div className="tm-note"><ShieldCheck size={17}/> This account will have Sales Counter access only.</div>
            {error && <div className="tm-alert tm-error">{error}</div>}
            <div className="tm-form-actions">
              <button type="button" className="tm-btn tm-secondary" onClick={() => setModal("")} disabled={saving}>Cancel</button>
              <button className="tm-btn tm-primary" type="submit" disabled={saving}>
                {saving ? <><LoaderCircle size={16} className="tm-spin"/> Saving...</> : modal === "create" ? "Create Account" : modal === "edit" ? "Save Changes" : "Reset Password"}
              </button>
            </div>
          </form>
        </section>
      </div>}
    </div>
  );
}
