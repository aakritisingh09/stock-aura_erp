import { useEffect, useState } from "react";
import {
  Settings, SlidersHorizontal, Building2, ShieldCheck, Bell,
  LockKeyhole, Globe2, Database, ClipboardList, Save, RotateCcw,
  Search, CheckCircle2, Info, ChevronRight, Sparkles,
  LogIn, LogOut, RefreshCw
} from "lucide-react";
import { useNotifications } from "../../context/NotificationContext";
import { useAuth } from "../../context/AuthContext";
import "./SettingsCenter.css";

const STORAGE_KEY = "stockAuraSuperAdminSettings";

const sections = [
  { id: "general", label: "General", description: "Application identity and workspace defaults", icon: SlidersHorizontal },
  { id: "organizations", label: "Organizations", description: "Organization policies and onboarding", icon: Building2 },
  { id: "access", label: "Roles & Access", description: "Access control and account policies", icon: ShieldCheck },
  { id: "notifications", label: "Notifications", description: "System alerts and communication preferences", icon: Bell },
  { id: "security", label: "Security", description: "Authentication and session policies", icon: LockKeyhole },
  { id: "regional", label: "Regional", description: "Language, currency and date preferences", icon: Globe2 },
  { id: "backup", label: "Backup & Data", description: "Backup policy and data management", icon: Database },
  { id: "audit", label: "Audit Logs", description: "Administrative activity and system history", icon: ClipboardList },
];

const defaults = {
  appName: "STOCK-AURA",
  supportEmail: "",
  supportPhone: "",
  companyWebsite: "",
  defaultBusinessType: "Fashion",
  organizationApproval: true,
  allowOrganizationCreation: true,
  defaultRole: "organization_admin",
  enforceOrganizationIsolation: true,
  allowSalesCounter: true,
  emailNotifications: true,
  securityNotifications: true,
  organizationNotifications: true,
  inventoryNotifications: true,
  weeklySummary: false,
  passwordLength: "8",
  requireUppercase: true,
  requireNumber: true,
  requireSpecial: true,
  sessionTimeout: "30",
  loginAlerts: true,
  currency: "INR",
  timezone: "Asia/Kolkata",
  dateFormat: "DD/MM/YYYY",
  language: "English",
  backupFrequency: "Daily",
  backupRetention: "30",
  maintenanceMode: false,
};

const fields = {
  general: [
    { key: "appName", label: "Application name", type: "text", hint: "Name displayed across the application." },
    { key: "supportEmail", label: "Support email", type: "email", hint: "Contact address for system support." },
    { key: "supportPhone", label: "Support phone", type: "text" },
    { key: "companyWebsite", label: "Website", type: "text" },
  ],
  organizations: [
    { key: "defaultBusinessType", label: "Default business type", type: "select", options: ["Fashion", "Grocery", "Electronics", "Pharmacy", "Furniture", "General Retail", "Other"] },
    { key: "organizationApproval", label: "Require organization approval", type: "toggle", hint: "Policy preference for future organization onboarding." },
    { key: "allowOrganizationCreation", label: "Allow organization creation", type: "toggle", hint: "Global preference for organization onboarding." },
  ],
  access: [
    { key: "defaultRole", label: "Default account role", type: "select", options: [{ value: "organization_admin", label: "Organization Admin" }, { value: "sales_counter", label: "Sales Counter" }] },
    { key: "enforceOrganizationIsolation", label: "Organization data isolation", type: "toggle", hint: "Keep each organization's data separate. Backend authorization remains authoritative." },
    { key: "allowSalesCounter", label: "Enable Sales Counter role", type: "toggle", hint: "Allow this role to be assigned to organization accounts." },
  ],
  notifications: [
    { key: "emailNotifications", label: "Email notifications", type: "toggle", hint: "Preference for system email notifications." },
    { key: "securityNotifications", label: "Security alerts", type: "toggle", hint: "Preference for login and security notifications." },
    { key: "organizationNotifications", label: "Organization updates", type: "toggle" },
    { key: "inventoryNotifications", label: "Inventory alerts", type: "toggle" },
    { key: "weeklySummary", label: "Weekly summary", type: "toggle" },
  ],
  security: [
    { key: "passwordLength", label: "Minimum password length", type: "select", options: ["8", "10", "12", "14", "16"] },
    { key: "sessionTimeout", label: "Session timeout (minutes)", type: "select", options: ["15", "30", "60", "120", "240"] },
    { key: "requireUppercase", label: "Require uppercase letter", type: "toggle" },
    { key: "requireNumber", label: "Require a number", type: "toggle" },
    { key: "requireSpecial", label: "Require special character", type: "toggle" },
    { key: "loginAlerts", label: "Login alerts", type: "toggle" },
  ],
  regional: [
    { key: "currency", label: "Default currency", type: "select", options: [{ value: "INR", label: "INR ? Indian Rupee" }, { value: "USD", label: "USD ? US Dollar" }, { value: "EUR", label: "EUR ? Euro" }, { value: "GBP", label: "GBP ? British Pound" }] },
    { key: "timezone", label: "Timezone", type: "select", options: [{ value: "Asia/Kolkata", label: "India Standard Time (IST)" }, { value: "UTC", label: "UTC" }, { value: "Asia/Dubai", label: "Gulf Standard Time" }, { value: "Europe/London", label: "London" }] },
    { key: "dateFormat", label: "Date format", type: "select", options: ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"] },
    { key: "language", label: "Application language", type: "select", options: ["English", "Hindi"] },
  ],
  backup: [
    { key: "backupFrequency", label: "Backup frequency preference", type: "select", options: ["Daily", "Weekly", "Monthly", "Manual"] },
    { key: "backupRetention", label: "Retention period (days)", type: "select", options: ["7", "15", "30", "60", "90", "180"] },
    { key: "maintenanceMode", label: "Maintenance mode preference", type: "toggle", hint: "Saved as a preference only. It does not activate server maintenance mode." },
  ],
};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return { ...defaults, ...saved };
  } catch {
    return { ...defaults };
  }
}

function Field({ field, value, onChange }) {
  if (field.type === "toggle") {
    return (
      <div className="sc-setting-row">
        <div className="sc-setting-copy">
          <strong>{field.label}</strong>
          {field.hint && <span>{field.hint}</span>}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(value)}
          className={`sc-switch ${value ? "is-on" : ""}`}
          onClick={() => onChange(!value)}
        >
          <span />
        </button>
      </div>
    );
  }

  return (
    <label className="sc-field">
      <span>{field.label}</span>
      {field.type === "select" ? (
        <select value={value} onChange={e => onChange(e.target.value)}>
          {field.options.map(option => {
            const item = typeof option === "string" ? { value: option, label: option } : option;
            return <option key={item.value} value={item.value}>{item.label}</option>;
          })}
        </select>
      ) : (
        <input
          type={field.type}
          value={value}
          placeholder={field.key === "supportEmail" ? "support@example.com" : "Enter value"}
          onChange={e => onChange(e.target.value)}
        />
      )}
      {field.hint && <small>{field.hint}</small>}
    </label>
  );
}

export default function SettingsCenter() {
  const { notify, confirm } = useNotifications();
  const { token } = useAuth();
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [auditFilter, setAuditFilter] = useState("all");
  const [active, setActive] = useState("general");
  const [settings, setSettings] = useState(loadSettings);
  const [savedSettings, setSavedSettings] = useState(loadSettings);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = "Settings | STOCK-AURA";
    return () => { document.title = "STOCK-AURA"; };
  }, []);


  const loadAuditLogs = async () => {
    if (!token) {
      setAuditError("Your session is unavailable. Please sign in again.");
      return;
    }

    setAuditLoading(true);
    setAuditError("");

    try {
      const apiBase = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;
      const filter = auditFilter === "all" ? "" : `&event_type=${auditFilter}`;
      const response = await fetch(`${apiBase}/auth/audit-logs?skip=0&limit=100${filter}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load audit records.");
      }

      setAuditLogs(data.items || []);
      setAuditTotal(data.total || 0);
    } catch (error) {
      setAuditError(error.message || "Unable to load audit records.");
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    if (active === "audit") loadAuditLogs();
  }, [active, token, auditFilter]);

  const current = sections.find(section => section.id === active);
  const Icon = current.icon;
  const dirty = JSON.stringify(settings) !== JSON.stringify(savedSettings);

  const update = (key, value) => {
    setSettings(previous => ({ ...previous, [key]: value }));
  };

  const save = () => {
    setSaving(true);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      setSavedSettings({ ...settings });
      notify.success("Settings saved in this browser.");
    } catch {
      notify.error("Unable to save settings in this browser.");
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    const accepted = await confirm({
      title: "Reset configuration?",
      message: "All settings on this page will return to their default values.",
      confirmText: "Reset settings",
      tone: "danger",
    });
    if (!accepted) return;
    setSettings({ ...defaults });
    setSavedSettings({ ...defaults });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
    notify.success("Settings restored to defaults.");
  };

  const filteredSections = sections.filter(section =>
    `${section.label} ${section.description}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main className="settings-center">
      <div className="sc-fixed-header">
      <div className="sc-breadcrumb"><span>Administration</span><ChevronRight size={14} /><strong>Settings</strong></div>

      <header className="sc-header">
        <div>
          <div className="sc-eyebrow"><Settings size={14} /> SYSTEM CONFIGURATION</div>
          <h1>Settings Center</h1>
          <p>Manage global preferences, organization policies and platform configuration.</p>
        </div>
        <div className="sc-header-actions">
          <span className="sc-status"><span /> Super Admin</span>
          <button className="sc-reset-btn" onClick={reset}><RotateCcw size={16} /> Reset</button>
          <button className="sc-save-btn" onClick={save} disabled={!dirty || saving}>
            <Save size={16} /> {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </header>

      <section className="sc-overview">
        <div className="sc-overview-icon"><Sparkles size={22} /></div>
        <div><strong>Global platform configuration</strong><p>These preferences are managed from the Super Admin workspace. Organization-specific settings remain separate.</p></div>
        <div className="sc-overview-meta"><span className="sc-live-dot" /> Configuration workspace</div>
      </section>
      </div>

      <div className="sc-layout">
        <aside className="sc-sidebar">
          <div className="sc-side-title">CONFIGURATION</div>
          <div className="sc-search"><Search size={15} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a setting..." /></div>
          <nav>
            {filteredSections.map(section => {
              const SectionIcon = section.icon;
              return (
                <button key={section.id} className={`sc-nav-item ${active === section.id ? "active" : ""}`} onClick={() => setActive(section.id)}>
                  <SectionIcon size={18} />
                  <span>{section.label}<small>{section.description}</small></span>
                  <ChevronRight size={15} className="sc-nav-arrow" />
                </button>
              );
            })}
            {filteredSections.length === 0 && <p className="sc-no-results">No matching sections.</p>}
          </nav>
          <div className="sc-sidebar-foot"><ShieldCheck size={17} /><span>Protected admin workspace</span></div>
        </aside>

        <section className="sc-content">
          <div className="sc-content-heading">
            <div className="sc-section-icon"><Icon size={22} /></div>
            <div><span>SETTINGS / {current.label.toUpperCase()}</span><h2>{current.label}</h2><p>{current.description}</p></div>
          </div>

          <div className="sc-main-scroll">
          {active === "audit" ? (
            <div className="sc-audit-panel">
              <div className="sc-audit-toolbar">
                <div>
                  <h3>Authentication history</h3>
                  <p>{auditTotal} recorded events ? Latest 100 records</p>
                </div>
                <div className="sc-audit-actions">
                  <select
                    aria-label="Filter audit events"
                    value={auditFilter}
                    onChange={event => setAuditFilter(event.target.value)}
                  >
                    <option value="all">All events</option>
                    <option value="login">Logins</option>
                    <option value="logout">Logouts</option>
                  </select>
                  <button type="button" onClick={loadAuditLogs} disabled={auditLoading}>
                    <RefreshCw size={15} /> Refresh
                  </button>
                </div>
              </div>

              {auditError && <div className="sc-audit-error">{auditError}</div>}

              {auditLoading ? (
                <div className="sc-audit-empty">Loading authentication records...</div>
              ) : auditLogs.length === 0 && !auditError ? (
                <div className="sc-audit-empty">
                  <ClipboardList size={25} />
                  <strong>No authentication records yet</strong>
                  <span>Successful logins and explicit sign-outs will appear here.</span>
                </div>
              ) : (
                <div className="sc-audit-table-wrap">
                  <table className="sc-audit-table">
                    <thead>
                      <tr>
                        <th>EVENT</th>
                        <th>USER</th>
                        <th>ROLE</th>
                        <th>IP ADDRESS</th>
                        <th>DATE &amp; TIME</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map(record => (
                        <tr key={record.id}>
                          <td>
                            <span className={`sc-audit-event ${record.event_type}`}>
                              {record.event_type === "login" ? <LogIn size={14} /> : <LogOut size={14} />}
                              {record.event_type === "login" ? "Login" : "Logout"}
                            </span>
                          </td>
                          <td>
                            <strong>{record.user_name}</strong>
                            <small>{record.user_email || "No email / login ID"}</small>
                          </td>
                          <td><span className="sc-audit-role">{record.user_role.replaceAll("_", " ")}</span></td>
                          <td>{record.ip_address || "?"}</td>
                          <td>{record.created_at ? new Date(record.created_at).toLocaleString() : "?"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="sc-audit-footnote">
                <Info size={14} /> Records are stored in the backend database. Only Super Admin accounts can access this history.
              </div>
            </div>
          ) : active === "backup" ? (
            <>
              <div className="sc-info-panel sc-backup-panel">
                <div className="sc-info-icon"><Database size={23} /></div>
                <h3>Backup policy preferences</h3>
                <p>Configure your preferred backup schedule and retention period below. Actual database backup and restore require a secure backend service.</p>
                <div className="sc-info-note"><Info size={16} /> Saving these preferences does not create or restore a database backup.</div>
              </div>
              <div className="sc-card">
                <div className="sc-card-heading"><h3>Data management preferences</h3><span>POLICY</span></div>
                {fields.backup.map(field => <Field key={field.key} field={field} value={settings[field.key]} onChange={value => update(field.key, value)} />)}
              </div>
            </>
          ) : (
            <div className="sc-card">
              <div className="sc-card-heading"><div><h3>{current.label} preferences</h3><p>Update the configuration values below.</p></div><span>EDITABLE</span></div>
              {fields[active].map(field => <Field key={field.key} field={field} value={settings[field.key]} onChange={value => update(field.key, value)} />)}
            </div>
          )}

          {active !== "audit" && <div className="sc-footnote"><Info size={14} /> Preferences are currently stored in this browser. Server-wide enforcement requires backend integration.</div>}
          </div>
          {active !== "audit" && <div className="sc-bottom-bar">
            <div className="sc-unsaved">{dirty ? <><span className="sc-unsaved-dot" /> You have unsaved changes</> : <><CheckCircle2 size={15} /> All changes saved locally</>}</div>
            <button className="sc-save-btn" onClick={save} disabled={!dirty || saving}><Save size={16} /> Save changes</button>
          </div>}
        </section>
      </div>
    </main>
  );
}
