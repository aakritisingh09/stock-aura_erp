import { useCallback, useEffect, useState } from "react";
import {
  Users, UserPlus, RefreshCw, Search, ShieldCheck,
  Building2, UserCheck, UserX, X, LoaderCircle
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import "./AdminManagement.css";

const API_BASE = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;

async function apiRequest(endpoint, token, options = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers
    }
  });

  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.detail || `Request failed (${response.status})`);
  return data;
}

const emptyForm = {
  full_name: "",
  email: "",
  phone: "",
  password: "",
  organization_id: "",
  role_name: "organization_admin"
};

export default function AdminManagement() {
  const { confirm, notify } = useNotifications();
  const { token, user } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [otpAdmin, setOtpAdmin] = useState(null);
  const [otpValue, setOtpValue] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);


  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const [adminResult, orgResult] = await Promise.allSettled([
      apiRequest("/auth/admins?skip=0&limit=200", token),
      apiRequest("/organizations/?page=1&page_size=100", token)
    ]);

    if (adminResult.status === "fulfilled") {
      setAdmins(Array.isArray(adminResult.value) ? adminResult.value : []);
    } else {
      setError(adminResult.reason?.message || "Could not load accounts.");
    }

    if (orgResult.status === "fulfilled") {
      const data = orgResult.value;
      const items = Array.isArray(data) ? data : (data?.items || []);
      setOrganizations(items);
      console.log("STOCK-AURA organizations loaded:", items.length, items);
    } else {
      setOrganizations([]);
      notify.error(orgResult.reason?.message || "Could not load organizations.");
    }

    setLoading(false);
  }, [token, notify]);
  useEffect(() => { loadData(); }, [loadData]);

  const updateForm = e => {
    setForm(previous => ({ ...previous, [e.target.name]: e.target.value }));
  };

  const createAdmin = async e => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        full_name: form.full_name.trim(),
        organization_id: Number(form.organization_id),
      };

      const selectedRole = editingAdmin?.role_name || form.role_name;

      if (selectedRole === "organization_admin") {
        payload.email = form.email.trim().toLowerCase();
        payload.phone = form.phone.trim() || null;
      }

      if (!editingAdmin) {
        payload.password = form.password;
        payload.role_name = form.role_name;
      }

      const result = await apiRequest(
        editingAdmin ? `/auth/admins/${editingAdmin.id}` : "/auth/admins",
        token,
        {
          method: editingAdmin ? "PUT" : "POST",
          body: JSON.stringify(payload)
        }
      );

      if (!editingAdmin && form.role_name === "organization_admin") {
        setOtpAdmin(result);
        setOtpValue("");
        notify.success("Verification OTP sent to " + result.email);
        await loadData();
        return;
      }

      if (!editingAdmin && form.role_name === "sales_counter") {
        const message = `Sales Counter created successfully. Login ID: ${result.login_id}`;
        setSuccess(message);
        notify.success(message);
        setForm(emptyForm);
        setShowForm(false);
        await loadData();
        return;
      }

      setForm(emptyForm);
      setEditingAdmin(null);
      setShowForm(false);
      setSuccess("Account updated successfully.");
      notify.success("Account updated successfully.");
      await loadData();
    } catch (err) {
      setError(err.message);
      notify.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const verifyAdminOtp = async e => {
    e.preventDefault();

    if (!otpAdmin || !/^[0-9]{6}$/.test(otpValue)) return;

    setVerifyingOtp(true);
    setError("");

    try {
      const result = await apiRequest(
        `/auth/admins/${otpAdmin.admin_id}/verify-otp`,
        token,
        {
          method: "POST",
          body: JSON.stringify({ otp: otpValue })
        }
      );

      notify.success(result.message || "Email verified successfully.");
      setOtpAdmin(null);
      setOtpValue("");
      setForm(emptyForm);
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err.message);
      notify.error(err.message);
    } finally {
      setVerifyingOtp(false);
    }
  };

  const resendAdminOtp = async () => {
    if (!otpAdmin) return;

    setResendingOtp(true);
    setError("");

    try {
      const result = await apiRequest(
        `/auth/admins/${otpAdmin.admin_id}/resend-otp`,
        token,
        { method: "POST" }
      );
      notify.success(result.message || "New OTP sent successfully.");
    } catch (err) {
      setError(err.message);
      notify.error(err.message);
    } finally {
      setResendingOtp(false);
    }
  };

  const toggleStatus = async admin => {
    const nextStatus = !admin.is_active;
    const accepted = await confirm({
      title: `${nextStatus ? "Activate" : "Deactivate"} administrator?`,
      message: `Are you sure you want to ${nextStatus ? "activate" : "deactivate"} ${admin.full_name}?`,
      confirmText: nextStatus ? "Activate account" : "Deactivate account",
      tone: nextStatus ? "primary" : "danger"
    });
    if (!accepted) return;

    setUpdatingId(admin.id);
    setError("");
    setSuccess("");

    try {
      await apiRequest(`/auth/admins/${admin.id}/status`, token, {
        method: "PATCH",
        body: JSON.stringify({ is_active: nextStatus })
      });

      setSuccess(`Account ${nextStatus ? "activated" : "deactivated"} successfully.`);
      notify.success(`Account ${nextStatus ? "activated" : "deactivated"} successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message);
      notify.error(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredAdmins = admins.filter(admin =>
    `${admin.full_name || ""} ${admin.email || ""} ${admin.login_id || ""} ${admin.organization_name || ""} ${admin.role_name || ""}`
      .toLowerCase().includes(search.toLowerCase())
  );

  const activeCount = admins.filter(a => a.is_active).length;

  const selectedOrganization = organizations.find(
    org => String(org.id) === String(form.organization_id)
  );

  const selectedOrgAccounts = admins.filter(
    admin => Number(admin.organization_id) === Number(form.organization_id)
  );

  const openEdit = admin => {
    setEditingAdmin(admin);
    setForm({
      full_name: admin.full_name || "",
      email: admin.email || "",
      phone: admin.phone || "",
      password: "",
      organization_id: String(admin.organization_id || ""),
      role_name: admin.role_name || "organization_admin"
    });
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const openCreate = () => {
    setEditingAdmin(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  if (user?.role_name !== "super_admin") {
    return <div className="am-panel">You are not authorized to manage accounts.</div>;
  }

  return (
    <div className="am-page">
      <div className="am-heading">
        <div>
          <span className="am-eyebrow">ACCESS CONTROL</span>
          <h1>Admin Management</h1>
          <p>Create and manage organization administrators and sales counter accounts.</p>
        </div>
        <div className="am-heading-actions">
          <button className="am-btn am-btn-secondary" onClick={loadData}>
            <RefreshCw size={16}/> Refresh
          </button>
          <button className="am-btn am-btn-primary" onClick={openCreate}>
            <UserPlus size={17}/> Create Account
          </button>
        </div>
      </div>

      {error && <div className="am-alert am-error">{error}</div>}
      {success && <div className="am-alert am-success">{success}</div>}

      <div className="am-stats">
        <div className="am-stat-card">
          <div className="am-stat-icon"><Users size={21}/></div>
          <div><span>Total Accounts</span><strong>{admins.length}</strong></div>
        </div>
        <div className="am-stat-card">
          <div className="am-stat-icon am-green"><UserCheck size={21}/></div>
          <div><span>Active Accounts</span><strong>{activeCount}</strong></div>
        </div>
        <div className="am-stat-card">
          <div className="am-stat-icon am-red"><UserX size={21}/></div>
          <div><span>Inactive Accounts</span><strong>{admins.length - activeCount}</strong></div>
        </div>
        <div className="am-stat-card">
          <div className="am-stat-icon am-purple"><Building2 size={21}/></div>
          <div><span>Organizations</span><strong>{organizations.length}</strong></div>
        </div>
      </div>

      <section className="am-panel">
        <div className="am-panel-heading">
          <div>
            <h2>Organization Accounts</h2>
            <p>Accounts registered in your STOCK-AURA system.</p>
          </div>
          <div className="am-search">
            <Search size={17}/>
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search accounts..."/>
          </div>
        </div>

        <div className="am-table-wrap">
          <table className="am-table">
            <thead><tr>
              <th>ACCOUNT</th><th>ORGANIZATION</th><th>ROLE</th>
              <th>STATUS</th><th>VERIFICATION</th><th>ACTION</th>
            </tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="am-empty">
                  <LoaderCircle className="am-spin" size={20}/> Loading accounts...
                </td></tr>
              ) : filteredAdmins.length === 0 ? (
                <tr><td colSpan="6" className="am-empty">No matching accounts found.</td></tr>
              ) : filteredAdmins.map(admin => (
                <tr key={admin.id}>
                  <td><div className="am-account">
                    <div className="am-avatar">{admin.full_name?.charAt(0)?.toUpperCase() || "U"}</div>
                    <div><strong>{admin.full_name}</strong><span>{admin.role_name === "sales_counter" ? admin.login_id : admin.email}</span></div>
                  </div></td>
                  <td>{admin.organization_name}</td>
                  <td><span className="am-role">
                    {admin.role_name === "organization_admin" ? "Organization Admin" : "Sales Counter"}
                  </span></td>
                  <td><span className={`am-status ${admin.is_active ? "active" : "inactive"}`}>
                    {admin.is_active ? "Active" : "Inactive"}
                  </span></td>
                  <td>{admin.is_verified ? "Verified" : "Unverified"}</td>
                  <td>
                    <div className="am-row-actions">
                      <button className="am-action am-edit-action"
                        onClick={() => openEdit(admin)}>Edit</button>
                      <button className={`am-action ${admin.is_active ? "deactivate" : "activate"}`}
                        disabled={updatingId === admin.id} onClick={() => toggleStatus(admin)}>
                        {updatingId === admin.id ? <LoaderCircle size={15} className="am-spin"/> :
                          admin.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showForm && (
        <div className="am-modal-backdrop" onMouseDown={e => {
          if (e.target === e.currentTarget && !saving) setShowForm(false);
        }}>
          <section className="am-modal">
            <div className="am-modal-heading">
              <div>
                <span className="am-eyebrow">{editingAdmin ? "EDIT ACCOUNT" : "NEW ACCOUNT"}</span>
                <h2>{editingAdmin ? "Edit Organization Account" : "Create Organization Account"}</h2>
                <p>{editingAdmin ? "Update account details or change its organization assignment." : "Assign a role and organization to the new account."}</p>
              </div>
              <button className="am-close" disabled={saving}
                onClick={() => setShowForm(false)}><X size={20}/></button>
            </div>

            {!otpAdmin ? (
              <form onSubmit={createAdmin} className="am-form">
                <label>Full name
                  <input name="full_name" value={form.full_name} onChange={updateForm}
                    placeholder="Enter full name" minLength="2" maxLength="150" required/>
                </label>

                {(editingAdmin ? editingAdmin.role_name === "organization_admin" : form.role_name === "organization_admin") && <>
                  <label>Email address
                    <input name="email" type="email" value={form.email} onChange={updateForm}
                      placeholder="admin@company.com" required/>
                  </label>

                  <label>Phone number
                    <input name="phone" value={form.phone} onChange={updateForm}
                      placeholder="Optional phone number" maxLength="30"/>
                  </label>
                </>}

                <label>Organization
                  <select name="organization_id" value={form.organization_id}
                    onChange={updateForm} required>
                    <option value="">Select organization</option>
                    {organizations.map(org => (
                      <option key={org.id} value={org.id}>
                        {org.name}{org.is_active === false ? " (Inactive)" : ""}
                      </option>
                    ))}
                  </select>
                </label>

                {!editingAdmin && (
                  <label>Account role
                    <select name="role_name" value={form.role_name} onChange={updateForm}>
                      <option value="organization_admin">Organization Admin</option>
                      <option value="sales_counter">Sales Counter</option>
                    </select>
                  </label>
                )}

                {!editingAdmin && (
                  <label>Temporary password
                    <input name="password" type="password" value={form.password}
                      onChange={updateForm} placeholder="Minimum 12 characters"
                      minLength="12" maxLength="128" autoComplete="new-password" required/>
                  </label>
                )}

                {selectedOrganization && (
                  <div className="am-org-preview">
                    <div className="am-org-preview-heading">
                      <Building2 size={19}/>
                      <div>
                        <strong>{selectedOrganization.name}</strong>
                        <span>{selectedOrganization.code} ? {selectedOrganization.business_type}</span>
                      </div>
                    </div>
                    <div className="am-org-preview-grid">
                      <span><b>Location</b>{[selectedOrganization.address, selectedOrganization.city, selectedOrganization.state, selectedOrganization.pincode].filter(Boolean).join(", ") || "Not provided"}</span>
                      <span><b>Email</b>{selectedOrganization.email || "Not provided"}</span>
                      <span><b>Phone</b>{selectedOrganization.phone || "Not provided"}</span>
                      <span><b>Organization Admins</b>{selectedOrgAccounts.filter(a => a.role_name === "organization_admin").length}</span>
                      <span><b>Total Assigned Accounts</b>{selectedOrgAccounts.length}</span>
                    </div>
                    <div className="am-org-admin-list">
                      <b>Assigned accounts</b>
                      {selectedOrgAccounts.length ? selectedOrgAccounts.map(account => (
                        <span key={account.id}>
                          {account.full_name} ? {account.role_name === "organization_admin" ? "Organization Admin" : "Sales Counter"}
                        </span>
                      )) : <span>No accounts assigned yet.</span>}
                    </div>
                  </div>
                )}

                <div className="am-form-note">
                  <ShieldCheck size={17}/>
                  {editingAdmin
                    ? "Changing the organization moves this account to the selected organization."
                    : form.role_name === "sales_counter"
                      ? "A unique Counter ID will be generated automatically. The staff member signs in using that ID and the password you set. No email or phone is required."
                      : "A six-digit email OTP will be sent. The account remains unverified until confirmation."}
                </div>

                <div className="am-form-actions">
                  <button type="button" className="am-btn am-btn-secondary"
                    onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                  <button type="submit" className="am-btn am-btn-primary"
                    disabled={saving || organizations.filter(o => o.is_active !== false).length === 0}>
                    {saving
                      ? <><LoaderCircle size={16} className="am-spin"/> Saving...</>
                      : <><UserPlus size={16}/> {editingAdmin ? "Save Changes" : "Create Account"}</>}
                  </button>
                </div>

                {organizations.filter(o => o.is_active !== false).length === 0 &&
                  <p className="am-form-warning">Create an active organization before creating an account.</p>}
              </form>
            ) : (
              <form onSubmit={verifyAdminOtp} className="am-form">
                <div className="am-form-note">
                  <ShieldCheck size={19}/>
                  <span>
                    Verification code sent to <strong>{otpAdmin.email}</strong>.
                    Enter the six-digit code. It expires in 5 minutes.
                  </span>
                </div>

                <label>Six-digit verification code
                  <input
                    type="text"
                    value={otpValue}
                    onChange={e => setOtpValue(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                    placeholder="Enter OTP"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                  />
                </label>

                {error && <p className="am-form-warning">{error}</p>}

                <div className="am-form-actions">
                  <button type="button" className="am-btn am-btn-secondary"
                    onClick={resendAdminOtp}
                    disabled={resendingOtp || verifyingOtp}>
                    {resendingOtp ? "Sending..." : "Resend OTP"}
                  </button>

                  <button type="submit" className="am-btn am-btn-primary"
                    disabled={verifyingOtp || otpValue.length !== 6}>
                    {verifyingOtp
                      ? <><LoaderCircle size={16} className="am-spin"/> Verifying...</>
                      : <><ShieldCheck size={16}/> Verify Email</>}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
