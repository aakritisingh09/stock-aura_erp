
import React, { useEffect, useState, useCallback } from "react";
import "./OperationsPage.css";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";

const API = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;

const loadRazorpayScript = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );

    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => reject(new Error("Unable to load Razorpay checkout.")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => reject(new Error("Unable to load Razorpay checkout."));
    document.body.appendChild(script);
  });

export default function OperationsPage({ module = "customers" }) {
  const { confirm, notify } = useNotifications();
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [organizationId, setOrganizationId] = useState(user?.organization_id || "");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({});
  const [items, setItems] = useState([{ product_id: "", quantity: 1, unit_price: "", unit_cost: "", tax_rate: 0 }]);

  const token = localStorage.getItem("stockAuraToken");
  const isSuper = user?.role_name === "super_admin";
  const titles = {
    customers: "Customers",
    suppliers: "Suppliers",
    sales: "Sales & Invoices",
    purchases: "Purchase Orders"
  };
  const endpoint = module;
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  const request = async (url, options = {}) => {
    const response = await fetch(`${API}${url}`, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || "Request failed");
    return data;
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (isSuper) {
        const orgData = await request("/organizations/");
        setOrganizations(Array.isArray(orgData) ? orgData : orgData.items || []);
      }
      let url = `/${endpoint}/?page=1&limit=100`;
      if (organizationId) url += `&organization_id=${organizationId}`;
      if (search.trim()) url += `&search=${encodeURIComponent(search.trim())}`;
      const data = await request(url);
      setRows(data.items || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [module, organizationId, search, isSuper]);

  useEffect(() => { load(); }, [load]);

  const change = (key, value) => setForm(old => ({ ...old, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");

    try {
      let payload = { ...form };

      if (isSuper && organizationId) {
        payload.organization_id = Number(organizationId);
      }

      if (module === "sales" || module === "purchases") {
        payload.items = items.map(item => ({
          product_id: Number(item.product_id),
          quantity: Number(item.quantity),
          tax_rate: Number(item.tax_rate || 0),
          ...(module === "sales"
            ? (item.unit_price !== "" ? { unit_price: Number(item.unit_price) } : {})
            : (item.unit_cost !== "" ? { unit_cost: Number(item.unit_cost) } : {}))
        }));
      }

      const isRazorpay =
        module === "sales" &&
        String(payload.payment_method || "").trim().toLowerCase() === "razorpay";

      if (isRazorpay) {
        await loadRazorpayScript();

        payload.payment_method = "Razorpay";
        payload.payment_status = "unpaid";

        const sale = await request("/sales/", {
          method: "POST",
          body: JSON.stringify(payload)
        });

        if (!sale?.id) {
          throw new Error("Invoice was created, but its ID was not returned.");
        }

        const order = await request("/payments/create-order", {
          method: "POST",
          body: JSON.stringify({ sale_id: sale.id })
        });

        setShowForm(false);
        setForm({});
        setItems([{ product_id: "", quantity: 1, unit_price: "", unit_cost: "", tax_rate: 0 }]);
        await load();

        const checkout = new window.Razorpay({
          key: order.key_id,
          amount: order.amount,
          currency: order.currency,
          name: "STOCK-AURA",
          description: `Invoice ${sale.invoice_number || sale.id}`,
          order_id: order.order_id,
          handler: async (response) => {
            try {
              const result = await request("/payments/verify", {
                method: "POST",
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature
                })
              });

              if (!result.success) {
                throw new Error("Payment verification was not successful.");
              }

              setNotice("Razorpay payment verified successfully.");
              notify.success("Payment received and invoice marked as paid.");
              await load();
            } catch (verificationError) {
              setError(verificationError.message);
              notify.error(verificationError.message);
              await load();
            }
          },
          modal: {
            ondismiss: async () => {
              notify.error("Checkout closed. The invoice is still unpaid.");
              await load();
            }
          },
          theme: {
            color: "#5267d8"
          }
        });

        checkout.on("payment.failed", async (response) => {
          try {
            await request("/payments/failed", {
              method: "POST",
              body: JSON.stringify({ razorpay_order_id: order.order_id })
            });
          } catch (failureError) {
            console.error("Could not record payment failure:", failureError);
          }

          const message = response?.error?.description || "Razorpay payment failed.";
          setError(message);
          notify.error(message);
          await load();
        });

        checkout.open();
        return;
      }

      // Preserve existing cash, UPI, card and purchase behavior.
      await request(`/${endpoint}/`, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setShowForm(false);
      setForm({});
      setItems([{ product_id: "", quantity: 1, unit_price: "", unit_cost: "", tax_rate: 0 }]);
      setNotice("Record created successfully.");
      await load();
    } catch (e) {
      setError(e.message);
      notify.error(e.message);
    }
  };

  const receive = async (id) => {
    const accepted = await confirm({
      title: "Receive purchase?",
      message: "Receive this purchase and add its quantities to inventory stock?",
      confirmText: "Receive purchase",
      tone: "primary"
    });
    if (!accepted) return;
    try {
      await request(`/purchases/${id}/receive`, { method: "POST" });
      setNotice("Purchase received. Inventory has been updated.");
      notify.success("Purchase received. Inventory stock has been updated.");
      await load();
    } catch (e) {
      setError(e.message);
      notify.error(e.message);
    }
  };

  const money = value => `?${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const updateItem = (index, key, value) => setItems(old =>
    old.map((item, i) => i === index ? { ...item, [key]: value } : item)
  );

  const fields = module === "customers"
    ? [["name", "Customer name", true], ["phone", "Phone"], ["email", "Email"], ["address", "Address"], ["city", "City"], ["state", "State"], ["pincode", "PIN code"], ["notes", "Notes"]]
    : [["name", "Supplier name", true], ["company_name", "Company name"], ["phone", "Phone"], ["email", "Email"], ["gst_number", "GST number"], ["address", "Address"], ["city", "City"], ["state", "State"], ["pincode", "PIN code"], ["notes", "Notes"]];

  return (
    <div className="ops-page">
      <div className="ops-heading">
        <div>
          <span className="ops-eyebrow">STOCK AURA / MANAGEMENT</span>
          <h1>{titles[module]}</h1>
          <p>Manage your business records using live organization data.</p>
        </div>
        <button className="ops-primary" onClick={() => { setForm({}); setShowForm(true); }}>
          + {module === "sales" ? "Create Invoice" : module === "purchases" ? "New Purchase" : `Add ${module === "customers" ? "Customer" : "Supplier"}`}
        </button>
      </div>

      {isSuper && (
        <div className="ops-filter">
          <label>Organization</label>
          <select value={organizationId} onChange={e => setOrganizationId(e.target.value)}>
            <option value="">Select organization</option>
            {organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </div>
      )}

      <div className="ops-toolbar">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder={`Search ${titles[module].toLowerCase()}...`} />
        <button className="ops-secondary" onClick={load}>Refresh</button>
      </div>

      {error && <div className="ops-alert error">{error}</div>}
      {notice && <div className="ops-alert success">{notice}</div>}

      <div className="ops-table-wrap">
        {loading ? <div className="ops-empty">Loading records...</div> : (
          <table className="ops-table">
            <thead><tr>
              {module === "customers" && <><th>Customer</th><th>Phone</th><th>Email</th><th>City</th><th>Status</th></>}
              {module === "suppliers" && <><th>Supplier</th><th>Company</th><th>Phone</th><th>GST number</th><th>Status</th></>}
              {module === "sales" && <><th>Invoice</th><th>Date</th><th>Subtotal</th><th>Total</th><th>Payment</th><th>Status</th></>}
              {module === "purchases" && <><th>Reference</th><th>Date</th><th>Supplier ID</th><th>Total</th><th>Status</th><th>Action</th></>}
            </tr></thead>
            <tbody>
              {rows.map(row => <tr key={row.id}>
                {module === "customers" && <><td><strong>{row.name}</strong></td><td>{row.phone || "?"}</td><td>{row.email || "?"}</td><td>{row.city || "?"}</td><td><span className={`ops-status ${row.is_active ? "active" : "inactive"}`}>{row.is_active ? "Active" : "Inactive"}</span></td></>}
                {module === "suppliers" && <><td><strong>{row.name}</strong></td><td>{row.company_name || "?"}</td><td>{row.phone || "?"}</td><td>{row.gst_number || "?"}</td><td><span className={`ops-status ${row.is_active ? "active" : "inactive"}`}>{row.is_active ? "Active" : "Inactive"}</span></td></>}
                {module === "sales" && <><td><strong>{row.invoice_number}</strong></td><td>{row.created_at ? new Date(row.created_at).toLocaleDateString("en-IN") : "?"}</td><td>{money(row.subtotal)}</td><td><strong>{money(row.total_amount)}</strong></td><td>{row.payment_status}</td><td>{row.status}</td></>}
                {module === "purchases" && <><td><strong>{row.reference_number}</strong></td><td>{row.created_at ? new Date(row.created_at).toLocaleDateString("en-IN") : "?"}</td><td>{row.supplier_id}</td><td><strong>{money(row.total_amount)}</strong></td><td><span className={`ops-status ${row.status === "received" ? "active" : "pending"}`}>{row.status}</span></td><td>{row.status === "draft" && <button className="ops-small" onClick={() => receive(row.id)}>Receive stock</button>}</td></>}
              </tr>)}
              {!rows.length && <tr><td colSpan="6" className="ops-empty">No records found. Create your first record.</td></tr>}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <div className="ops-modal-backdrop" onClick={() => setShowForm(false)}>
          <form className="ops-modal" onSubmit={submit} onClick={e => e.stopPropagation()}>
            <div className="ops-modal-head"><h2>{module === "sales" ? "Create Invoice" : module === "purchases" ? "Create Purchase Order" : `Add ${module === "customers" ? "Customer" : "Supplier"}`}</h2><button type="button" onClick={() => setShowForm(false)}>?</button></div>

            {(module === "customers" || module === "suppliers") && (
              <div className="ops-form-grid">
                {fields.map(([key, label, required]) => <label key={key}>{label}
                  {key === "notes" || key === "address"
                    ? <textarea required={!!required} value={form[key] || ""} onChange={e => change(key, e.target.value)} />
                    : <input required={!!required} type={key === "email" ? "email" : "text"} value={form[key] || ""} onChange={e => change(key, e.target.value)} />}
                </label>)}
              </div>
            )}

            {module === "sales" && <>
              <div className="ops-form-grid">
                <label>Customer ID (optional)<input type="number" value={form.customer_id || ""} onChange={e => change("customer_id", e.target.value)} /></label>
                <label>Payment method<input placeholder="Cash / UPI / Card" value={form.payment_method || ""} onChange={e => change("payment_method", e.target.value)} /></label>
                <label>Payment status<select value={form.payment_status || "paid"} onChange={e => change("payment_status", e.target.value)}><option value="paid">Paid</option><option value="unpaid">Unpaid</option><option value="partial">Partial</option></select></label>
                <label>Discount amount<input type="number" min="0" value={form.discount_amount || 0} onChange={e => change("discount_amount", e.target.value)} /></label>
              </div>
              <h3 className="ops-subtitle">Invoice items</h3>
              {items.map((item, i) => <div className="ops-item-row" key={i}>
                <input required type="number" min="1" placeholder="Product ID" value={item.product_id} onChange={e => updateItem(i, "product_id", e.target.value)} />
                <input required type="number" min="1" placeholder="Qty" value={item.quantity} onChange={e => updateItem(i, "quantity", e.target.value)} />
                <input type="number" min="0" placeholder="Unit price (optional)" value={item.unit_price} onChange={e => updateItem(i, "unit_price", e.target.value)} />
                <input type="number" min="0" placeholder="Tax %" value={item.tax_rate} onChange={e => updateItem(i, "tax_rate", e.target.value)} />
                {items.length > 1 && <button type="button" className="ops-remove" onClick={() => setItems(old => old.filter((_, n) => n !== i))}>?</button>}
              </div>)}
              <button type="button" className="ops-secondary" onClick={() => setItems(old => [...old, { product_id: "", quantity: 1, unit_price: "", unit_cost: "", tax_rate: 0 }])}>+ Add item</button>
            </>}

            {module === "purchases" && <>
              <div className="ops-form-grid">
                <label>Supplier ID<input required type="number" min="1" value={form.supplier_id || ""} onChange={e => change("supplier_id", e.target.value)} /></label>
                <label>Reference number (optional)<input value={form.reference_number || ""} onChange={e => change("reference_number", e.target.value)} /></label>
              </div>
              <h3 className="ops-subtitle">Purchase items</h3>
              {items.map((item, i) => <div className="ops-item-row" key={i}>
                <input required type="number" min="1" placeholder="Product ID" value={item.product_id} onChange={e => updateItem(i, "product_id", e.target.value)} />
                <input required type="number" min="1" placeholder="Qty" value={item.quantity} onChange={e => updateItem(i, "quantity", e.target.value)} />
                <input required type="number" min="0" placeholder="Unit cost" value={item.unit_cost} onChange={e => updateItem(i, "unit_cost", e.target.value)} />
                <input type="number" min="0" placeholder="Tax %" value={item.tax_rate} onChange={e => updateItem(i, "tax_rate", e.target.value)} />
                {items.length > 1 && <button type="button" className="ops-remove" onClick={() => setItems(old => old.filter((_, n) => n !== i))}>?</button>}
              </div>)}
              <button type="button" className="ops-secondary" onClick={() => setItems(old => [...old, { product_id: "", quantity: 1, unit_price: "", unit_cost: "", tax_rate: 0 }])}>+ Add item</button>
            </>}

            <label className="ops-notes">Notes<textarea value={form.notes || ""} onChange={e => change("notes", e.target.value)} /></label>
            <div className="ops-modal-actions"><button type="button" className="ops-secondary" onClick={() => setShowForm(false)}>Cancel</button><button className="ops-primary" type="submit">Save record</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

