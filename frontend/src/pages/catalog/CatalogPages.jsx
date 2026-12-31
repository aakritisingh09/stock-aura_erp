import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ExcelJS from "exceljs";
import {
  Plus, Search, Pencil, Trash2, Download, Upload, X,
  RefreshCw, Package, Tags, AlertCircle, CheckCircle2,
  ChevronLeft, ChevronRight, FileSpreadsheet
} from "lucide-react";
import { catalogService } from "../../services/catalogService";
import { useNotifications } from "../../context/NotificationContext";
import "../../styles/catalog.css";

const PAGE_SIZES = [10, 25, 50, 100];

function CatalogHeading({ title, description, icon: Icon, onAdd, buttonText }) {
  return (
    <div className="catalog-heading">
      <div className="catalog-heading-title">
        <div className="catalog-heading-icon"><Icon size={24} /></div>
        <div>
          <span className="catalog-eyebrow">STOCK-AURA MANAGEMENT</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>
      <button className="catalog-primary-btn" onClick={onAdd}>
        <Plus size={18} /> {buttonText}
      </button>
    </div>
  );
}

function CatalogNotice({ notice, onClose }) {
  if (!notice) return null;
  return (
    <div className={`catalog-notice ${notice.type}`}>
      {notice.type === "error"
        ? <AlertCircle size={18} />
        : <CheckCircle2 size={18} />}
      <span>{notice.message}</span>
      <button onClick={onClose}><X size={16} /></button>
    </div>
  );
}

function CatalogStats({ items, label }) {
  const active = items.filter((item) => item.is_active).length;
  const inactive = items.length - active;

  return (
    <div className="catalog-stats">
      <div className="catalog-stat">
        <span>Total {label}</span>
        <strong>{items.length}</strong>
        <small>All records</small>
      </div>
      <div className="catalog-stat">
        <span>Active {label}</span>
        <strong>{active}</strong>
        <small>Currently active</small>
      </div>
      <div className="catalog-stat">
        <span>Inactive {label}</span>
        <strong>{inactive}</strong>
        <small>Disabled records</small>
      </div>
    </div>
  );
}

function CatalogPagination({ page, totalPages, pageSize, setPage, setPageSize, total }) {
  return (
    <div className="catalog-pagination">
      <span>
        Showing {total ? (page - 1) * pageSize + 1 : 0}
        {" - "}
        {Math.min(page * pageSize, total)} of {total}
      </span>
      <div className="catalog-pagination-controls">
        <label>
          Rows
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
        <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
          <ChevronLeft size={17} />
        </button>
        <span>Page {page} of {Math.max(totalPages, 1)}</span>
        <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
  );
}

function CategoryForm({ initial, organizations, onSave, onCancel, saving }) {
  const [form, setForm] = useState({
    organization_id: initial?.organization_id || "",
    name: initial?.name || "",
    description: initial?.description || "",
    is_active: initial?.is_active ?? true,
  });

  const change = (key, value) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const submit = (e) => {
    e.preventDefault();
    onSave({
      ...form,
      organization_id: Number(form.organization_id),
    });
  };

  return (
    <form className="catalog-form" onSubmit={submit}>
      <div className="catalog-form-heading">
        <div>
          <span className="catalog-eyebrow">CATEGORY DETAILS</span>
          <h3>{initial ? "Edit Category" : "Create Category"}</h3>
        </div>
        <button type="button" className="catalog-icon-btn" onClick={onCancel}>
          <X size={19} />
        </button>
      </div>

      <div className="catalog-form-grid">
        <label className="catalog-field full">
          Organization *
          <select
            required
            value={form.organization_id}
            onChange={(e) => change("organization_id", e.target.value)}
            disabled={!!initial}
          >
            <option value="">Select organization</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>{org.name}</option>
            ))}
          </select>
        </label>

        <label className="catalog-field full">
          Category Name *
          <input
            required
            maxLength={100}
            placeholder="e.g. Electronics"
            value={form.name}
            onChange={(e) => change("name", e.target.value)}
          />
        </label>

        <label className="catalog-field full">
          Description
          <textarea
            rows={3}
            placeholder="Enter category description"
            value={form.description}
            onChange={(e) => change("description", e.target.value)}
          />
        </label>

        <label className="catalog-checkbox full">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => change("is_active", e.target.checked)}
          />
          Active category
        </label>
      </div>

      <div className="catalog-form-actions">
        <button type="button" className="catalog-secondary-btn" onClick={onCancel}>
          Cancel
        </button>
        <button disabled={saving} className="catalog-primary-btn" type="submit">
          {saving ? "Saving..." : initial ? "Update Category" : "Save Category"}
        </button>
      </div>
    </form>
  );
}

function ProductForm({ initial, organizations, categories, onSave, onCancel, saving }) {
  const [form, setForm] = useState({
    organization_id: initial?.organization_id || "",
    category_id: initial?.category_id || "",
    name: initial?.name || "",
    sku: initial?.sku || "",
    barcode: initial?.barcode || "",
    description: initial?.description || "",
    unit: initial?.unit || "piece",
    cost_price: initial?.cost_price ?? 0,
    selling_price: initial?.selling_price ?? 0,
    tax_rate: initial?.tax_rate ?? 0,
    quantity: initial?.quantity ?? 0,
    reorder_level: initial?.reorder_level ?? 5,
    is_active: initial?.is_active ?? true,
  });

  const availableCategories = categories.filter(
    (category) =>
      String(category.organization_id) === String(form.organization_id) &&
      (category.is_active || String(category.id) === String(form.category_id))
  );

  const change = (key, value) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const submit = (e) => {
    e.preventDefault();
    onSave({
      ...form,
      organization_id: Number(form.organization_id),
      category_id: Number(form.category_id),
      cost_price: Number(form.cost_price),
      selling_price: Number(form.selling_price),
      tax_rate: Number(form.tax_rate),
      quantity: Number(form.quantity),
      reorder_level: Number(form.reorder_level),
      barcode: form.barcode.trim() || null,
    });
  };

  return (
    <form className="catalog-form" onSubmit={submit}>
      <div className="catalog-form-heading">
        <div>
          <span className="catalog-eyebrow">PRODUCT DETAILS</span>
          <h3>{initial ? "Edit Product" : "Create Product"}</h3>
        </div>
        <button type="button" className="catalog-icon-btn" onClick={onCancel}>
          <X size={19} />
        </button>
      </div>

      <div className="catalog-form-grid">
        <label className="catalog-field">
          Organization *
          <select
            required
            value={form.organization_id}
            disabled={!!initial}
            onChange={(e) => {
              change("organization_id", e.target.value);
              change("category_id", "");
            }}
          >
            <option value="">Select organization</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>{org.name}</option>
            ))}
          </select>
        </label>

        <label className="catalog-field">
          Category *
          <select
            required
            value={form.category_id}
            onChange={(e) => change("category_id", e.target.value)}
          >
            <option value="">Select category</option>
            {availableCategories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>

        <label className="catalog-field">
          Product Name *
          <input required value={form.name} onChange={(e) => change("name", e.target.value)} placeholder="Product name" />
        </label>

        <label className="catalog-field">
          SKU *
          <input required value={form.sku} onChange={(e) => change("sku", e.target.value)} placeholder="PRD-001" />
        </label>

        <label className="catalog-field">
          Barcode
          <input value={form.barcode} onChange={(e) => change("barcode", e.target.value)} placeholder="Barcode number" />
        </label>

        <label className="catalog-field">
          Unit *
          <select required value={form.unit} onChange={(e) => change("unit", e.target.value)}>
            {["piece", "kg", "gram", "liter", "ml", "box", "pack", "dozen", "meter", "set"].map((unit) => (
              <option key={unit} value={unit}>{unit}</option>
            ))}
          </select>
        </label>

        <label className="catalog-field">
          Cost Price *
          <input type="number" min="0" step="0.01" required value={form.cost_price} onChange={(e) => change("cost_price", e.target.value)} />
        </label>

        <label className="catalog-field">
          Selling Price *
          <input type="number" min="0" step="0.01" required value={form.selling_price} onChange={(e) => change("selling_price", e.target.value)} />
        </label>

        <label className="catalog-field">
          Tax Rate (%)
          <input type="number" min="0" max="100" step="0.01" value={form.tax_rate} onChange={(e) => change("tax_rate", e.target.value)} />
        </label>

        <label className="catalog-field">
          Opening Quantity
          <input type="number" min="0" value={form.quantity} onChange={(e) => change("quantity", e.target.value)} />
        </label>

        <label className="catalog-field">
          Reorder Level
          <input type="number" min="0" value={form.reorder_level} onChange={(e) => change("reorder_level", e.target.value)} />
        </label>

        <label className="catalog-field full">
          Description
          <textarea rows={2} value={form.description} onChange={(e) => change("description", e.target.value)} placeholder="Product description" />
        </label>

        <label className="catalog-checkbox full">
          <input type="checkbox" checked={form.is_active} onChange={(e) => change("is_active", e.target.checked)} />
          Active product
        </label>
      </div>

      <div className="catalog-form-actions">
        <button type="button" className="catalog-secondary-btn" onClick={onCancel}>Cancel</button>
        <button disabled={saving} className="catalog-primary-btn" type="submit">
          {saving ? "Saving..." : initial ? "Update Product" : "Save Product"}
        </button>
      </div>
    </form>
  );
}

function useCatalogData(type) {
  const [items, setItems] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [records, orgs, cats] = await Promise.all([
        type === "categories"
          ? catalogService.getCategories({ page: 1, page_size: 100 })
          : catalogService.getProducts({ page: 1, page_size: 100 }),
        catalogService.getOrganizations({ page: 1, page_size: 100 }),
        catalogService.getCategories({ page: 1, page_size: 100 }),
      ]);

      setItems(records.items || []);
      setOrganizations(orgs.items || []);
      setCategories(cats.items || []);
    } catch (err) {
      setError(err.message || "Unable to load records.");
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => { load(); }, [load]);

  return { items, setItems, organizations, categories, loading, error, load };
}

function CatalogPage({ type }) {
  const isProducts = type === "products";
  const title = isProducts ? "Products" : "Categories";
  const singular = isProducts ? "Product" : "Category";
  const Icon = isProducts ? Package : Tags;

  const { items, organizations, categories, loading, error, load } = useCatalogData(type);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [organizationFilter, setOrganizationFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  const filtered = useMemo(() => {
    const term = search.toLowerCase().trim();

    return items.filter((item) => {
      const matchesSearch = !term || [
        item.name, item.sku, item.barcode, item.description,
        item.category?.name
      ].some((value) => String(value || "").toLowerCase().includes(term));

      const matchesOrganization = !organizationFilter ||
        String(item.organization_id) === organizationFilter;

      const matchesStatus = statusFilter === "all" ||
        (statusFilter === "active" ? item.is_active : !item.is_active);

      return matchesSearch && matchesOrganization && matchesStatus;
    });
  }, [items, search, organizationFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage(1);
  }, [search, organizationFilter, statusFilter, pageSize]);

  const { confirm, notify: globalNotify } = useNotifications();

  const notify = (message, type = "success") => {
    setNotice({ message, type });
  };

  const openCreate = () => {
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setShowForm(true);
  };

  const save = async (data) => {
    setSaving(true);
    try {
      if (editing) {
        if (isProducts) await catalogService.updateProduct(editing.id, data);
        else await catalogService.updateCategory(editing.id, data);
        notify(`${singular} updated successfully.`);
      } else {
        if (isProducts) await catalogService.createProduct(data);
        else await catalogService.createCategory(data);
        notify(`${singular} created successfully.`);
      }
      setShowForm(false);
      setEditing(null);
      await load();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item) => {
    const accepted = await confirm({
      title: `Delete ${singular.toLowerCase()}?`,
      message: `Are you sure you want to delete "${item.name}"? This action cannot be undone.`,
      confirmText: "Delete permanently",
      tone: "danger"
    });
    if (!accepted) return;
    try {
      if (isProducts) await catalogService.deleteProduct(item.id);
      else await catalogService.deleteCategory(item.id);
      notify(`${singular} deleted successfully.`);
      globalNotify.success(`${singular} deleted successfully.`);
      await load();
    } catch (err) {
      notify(err.message, "error");
      globalNotify.error(err.message);
    }
  };

  const exportExcel = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(title);

      const columns = isProducts
        ? ["ID", "Organization ID", "Category ID", "Name", "SKU", "Barcode", "Description", "Unit", "Cost Price", "Selling Price", "Tax Rate", "Quantity", "Reorder Level", "Active"]
        : ["ID", "Organization ID", "Name", "Description", "Active"];

      sheet.addRow(columns);
      filtered.forEach((item) => {
        sheet.addRow(isProducts
          ? [item.id, item.organization_id, item.category_id, item.name, item.sku, item.barcode, item.description, item.unit, Number(item.cost_price), Number(item.selling_price), Number(item.tax_rate), item.quantity, item.reorder_level, item.is_active]
          : [item.id, item.organization_id, item.name, item.description, item.is_active]
        );
      });

      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF76533D" } };
      sheet.columns.forEach((column) => { column.width = 20; });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `stock-aura-${type}.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
      notify(`${title} exported successfully.`);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const downloadTemplate = async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(title);

    sheet.addRow(isProducts
      ? ["organization_id", "category_id", "name", "sku", "barcode", "description", "unit", "cost_price", "selling_price", "tax_rate", "quantity", "reorder_level", "is_active"]
      : ["organization_id", "name", "description", "is_active"]
    );

    sheet.addRow(isProducts
      ? [1, 1, "Wireless Mouse", "WM-001", "", "Wireless optical mouse", "piece", 300, 599, 18, 20, 5, true]
      : [1, "Electronics", "Electronic products", true]
    );

    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach((column) => { column.width = 22; });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `stock-aura-${type}-template.xlsx`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const readImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new Error("The Excel file has no worksheet.");

      const headers = sheet.getRow(1).values.slice(1).map((value) => String(value || "").trim().toLowerCase());
      const rows = [];

      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const record = {};
        headers.forEach((header, index) => {
          if (header) record[header] = row.getCell(index + 1).value;
        });
        if (Object.values(record).some((value) => value !== null && value !== undefined && value !== "")) {
          rows.push(record);
        }
      });

      const required = isProducts
        ? ["organization_id", "category_id", "name", "sku"]
        : ["organization_id", "name"];

      const missing = required.filter((key) => !headers.includes(key));
      if (missing.length) throw new Error(`Missing required columns: ${missing.join(", ")}`);

      const valid = [];
      const invalid = [];

      rows.forEach((row, index) => {
        const problems = [];
        required.forEach((key) => {
          if (row[key] === undefined || row[key] === null || row[key] === "") {
            problems.push(`${key} is required`);
          }
        });

        const org = organizations.find((item) => Number(item.id) === Number(row.organization_id));
        if (!org) problems.push("Organization ID does not exist");

        if (isProducts) {
          const category = categories.find((item) => Number(item.id) === Number(row.category_id));
          if (!category) problems.push("Category ID does not exist");
          else if (Number(category.organization_id) !== Number(row.organization_id)) {
            problems.push("Category does not belong to this organization");
          }

          if (Number(row.cost_price || 0) < 0 || Number(row.selling_price || 0) < 0) {
            problems.push("Prices cannot be negative");
          }
        }

        if (problems.length) invalid.push({ row: index + 2, problems: problems.join("; ") });
        else valid.push(row);
      });

      setImportPreview({ valid, invalid });
    } catch (err) {
      notify(err.message || "Could not read the Excel file.", "error");
    } finally {
      event.target.value = "";
    }
  };

  const confirmImport = async () => {
    if (!importPreview?.valid?.length) return;
    setImporting(true);
    let success = 0;
    const failures = [];

    for (const row of importPreview.valid) {
      try {
        const data = isProducts
          ? {
              organization_id: Number(row.organization_id),
              category_id: Number(row.category_id),
              name: String(row.name),
              sku: String(row.sku),
              barcode: row.barcode ? String(row.barcode) : null,
              description: row.description ? String(row.description) : null,
              unit: String(row.unit || "piece"),
              cost_price: Number(row.cost_price || 0),
              selling_price: Number(row.selling_price || 0),
              tax_rate: Number(row.tax_rate || 0),
              quantity: Number(row.quantity || 0),
              reorder_level: Number(row.reorder_level ?? 5),
              is_active: row.is_active === false || String(row.is_active).toLowerCase() === "false" ? false : true,
            }
          : {
              organization_id: Number(row.organization_id),
              name: String(row.name),
              description: row.description ? String(row.description) : null,
              is_active: row.is_active === false || String(row.is_active).toLowerCase() === "false" ? false : true,
            };

        if (isProducts) await catalogService.createProduct(data);
        else await catalogService.createCategory(data);
        success++;
      } catch (err) {
        failures.push(`${row.name}: ${err.message}`);
      }
    }

    setImporting(false);
    setImportPreview(null);
    await load();
    notify(
      `Imported ${success} ${singular.toLowerCase()} record(s). ${failures.length} failed.`,
      failures.length ? "error" : "success"
    );
  };

  return (
    <div className="catalog-page">
      <CatalogHeading
        title={title}
        description={isProducts
          ? "Manage your product catalog, pricing, SKUs and stock levels."
          : "Organize your inventory with organization-specific product categories."}
        icon={Icon}
        buttonText={`Add ${singular}`}
        onAdd={openCreate}
      />

      <CatalogNotice notice={notice} onClose={() => setNotice(null)} />

      {error && (
        <div className="catalog-error">
          <AlertCircle size={19} />
          <span>{error}</span>
          <button onClick={load}><RefreshCw size={16} /> Retry</button>
        </div>
      )}

      <CatalogStats items={items} label={title} />

      <section className="catalog-panel">
        <div className="catalog-toolbar">
          <div>
            <h3>{title} List</h3>
            <p>Manage and maintain your {title.toLowerCase()}.</p>
          </div>
          <div className="catalog-toolbar-actions">
            <button className="catalog-secondary-btn" onClick={downloadTemplate}>
              <FileSpreadsheet size={16} /> Template
            </button>
            <button className="catalog-secondary-btn" onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> Import Excel
            </button>
            <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={readImport} />
            <button className="catalog-secondary-btn" onClick={exportExcel}>
              <Download size={16} /> Export Excel
            </button>
            <button className="catalog-icon-btn" title="Refresh" onClick={load}>
              <RefreshCw size={17} />
            </button>
          </div>
        </div>

        <div className="catalog-filters">
          <div className="catalog-search">
            <Search size={18} />
            <input
              placeholder={`Search ${title.toLowerCase()}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && <button onClick={() => setSearch("")}><X size={15} /></button>}
          </div>

          <select value={organizationFilter} onChange={(e) => setOrganizationFilter(e.target.value)}>
            <option value="">All Organizations</option>
            {organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
          </select>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        {showForm && (
          <div className="catalog-form-wrap">
            {isProducts
              ? <ProductForm initial={editing} organizations={organizations} categories={categories} onSave={save} onCancel={() => setShowForm(false)} saving={saving} />
              : <CategoryForm initial={editing} organizations={organizations} onSave={save} onCancel={() => setShowForm(false)} saving={saving} />
            }
          </div>
        )}

        {importPreview && (
          <div className="catalog-import-preview">
            <div className="catalog-form-heading">
              <div>
                <span className="catalog-eyebrow">EXCEL IMPORT</span>
                <h3>Import Preview</h3>
              </div>
              <button className="catalog-icon-btn" onClick={() => setImportPreview(null)}><X size={18} /></button>
            </div>
            <div className="catalog-preview-stats">
              <span className="valid-count">{importPreview.valid.length} valid rows</span>
              <span className="invalid-count">{importPreview.invalid.length} invalid rows</span>
            </div>
            {importPreview.invalid.length > 0 && (
              <div className="catalog-invalid-list">
                {importPreview.invalid.slice(0, 10).map((item) => (
                  <p key={item.row}>Row {item.row}: {item.problems}</p>
                ))}
              </div>
            )}
            <div className="catalog-form-actions">
              <button className="catalog-secondary-btn" onClick={() => setImportPreview(null)}>Cancel</button>
              <button className="catalog-primary-btn" disabled={!importPreview.valid.length || importing} onClick={confirmImport}>
                {importing ? "Importing..." : `Import ${importPreview.valid.length} Valid Rows`}
              </button>
            </div>
          </div>
        )}

        <div className="catalog-table-wrap">
          <table className="catalog-table">
            <thead>
              <tr>
                <th>{isProducts ? "PRODUCT" : "CATEGORY"}</th>
                <th>ORGANIZATION</th>
                {isProducts && <th>SKU</th>}
                {isProducts && <th>CATEGORY</th>}
                {isProducts && <th>PRICE</th>}
                {isProducts && <th>STOCK</th>}
                {!isProducts && <th>DESCRIPTION</th>}
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={isProducts ? 8 : 5} className="catalog-empty">Loading {title.toLowerCase()}...</td></tr>
              ) : visible.length ? visible.map((item) => {
                const org = organizations.find((o) => o.id === item.organization_id);
                const category = categories.find((c) => c.id === item.category_id);

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="catalog-name-cell">
                        <div className="catalog-row-icon">{isProducts ? <span className="catalog-product-emoji">{item.emoji || "📦"}</span> : <Tags size={18} />}</div>
                        <div><strong>{item.name}</strong><small>ID: {item.id}</small></div>
                      </div>
                    </td>
                    <td>{org?.name || `Organization #${item.organization_id}`}</td>
                    {isProducts && <td><span className="catalog-code">{item.sku}</span></td>}
                    {isProducts && <td>{category?.name || `Category #${item.category_id}`}</td>}
                    {isProducts && <td>₹{Number(item.selling_price || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>}
                    {isProducts && <td>{item.quantity} {item.unit}</td>}
                    {!isProducts && <td className="catalog-description">{item.description || "—"}</td>}
                    <td><span className={`catalog-status ${item.is_active ? "active" : "inactive"}`}>{item.is_active ? "Active" : "Inactive"}</span></td>
                    <td>
                      <div className="catalog-row-actions">
                        <button title="Edit" onClick={() => openEdit(item)}><Pencil size={16} /></button>
                        <button title="Delete" className="delete" onClick={() => remove(item)}><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                );
              }) : (
                <tr><td colSpan={isProducts ? 8 : 5} className="catalog-empty">
                  {search || organizationFilter || statusFilter !== "all"
                    ? "No matching records found."
                    : `No ${title.toLowerCase()} created yet. Use Add ${singular} to get started.`}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        <CatalogPagination
          page={page}
          totalPages={totalPages}
          pageSize={pageSize}
          setPage={setPage}
          setPageSize={setPageSize}
          total={filtered.length}
        />
      </section>
    </div>
  );
}

export function CategoriesPage() {
  return <CatalogPage type="categories" />;
}

export function ProductsPage() {
  return <CatalogPage type="products" />;
}
