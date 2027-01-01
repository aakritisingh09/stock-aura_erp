import OperationsPage from "./pages/operations/OperationsPage";
import SalesCounterPage from "./pages/sales/SalesCounterPage";

import { useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  NavLink,
  useNavigate,
  Outlet,
} from "react-router-dom";

import {
  RevenueChart,
  ProductSalesChart,
  InventoryChart,
  SalesDistributionChart,
} from "./components/DashboardCharts";

import {
  LayoutDashboard,
  Building2,
  Tags,
  Package,
  Boxes,
  ShoppingCart,
  ShoppingBag,
  Users,
  Truck,
  ChartNoAxesCombined,
  Settings,
  LogOut,
  Menu,
  X,
  Search,
  Bell,
  Plus,
  ArrowUpRight,
  TrendingUp,
  Wallet,
  AlertTriangle,
  ChevronDown,
} from "lucide-react";

import { AuthProvider, useAuth } from "./context/AuthContext";
import DashboardPage from "./pages/dashboard/DashboardPage";
import ShopAdminDashboard from "./pages/dashboard/ShopAdminDashboard";
import InventoryPage from "./pages/inventory/InventoryPage";
import OrganizationsPage from "./pages/organizations/OrganizationsPage";
import MyShopPage from "./pages/organizations/MyShopPage";
import Login from "./pages/auth/Login";
import CompleteRegistration from "./pages/auth/CompleteRegistration";
import { CategoriesPage, ProductsPage } from "./pages/catalog/CatalogPages";
import AdminManagement from "./pages/admin/AdminManagement";
import TeamManagement from "./pages/admin/TeamManagement";
import ReportsPage from "./pages/reports/ReportsPage";
import SettingsCenter from "./pages/settings/SettingsCenter";
import "./styles/global.css";
import "./styles/dashboard.css";
import "./styles/consistency.css";

const superAdminNavigation = [
  { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
  { label: "Organizations", path: "/organizations", icon: Building2 },
  { label: "Admin Management", path: "/admins", icon: Users },
  { label: "Categories", path: "/categories", icon: Tags },
  { label: "Products", path: "/products", icon: Package },
  { label: "Inventory", path: "/inventory", icon: Boxes },
  { label: "Sales", path: "/sales", icon: ShoppingCart },
  { label: "Purchases", path: "/purchases", icon: ShoppingBag },
  { label: "Customers", path: "/customers", icon: Users },
  { label: "Suppliers", path: "/suppliers", icon: Truck },
  { label: "Reports", path: "/reports", icon: ChartNoAxesCombined },
  { label: "Settings", path: "/settings", icon: Settings },
];

const shopAdminNavigation = [
  { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
  { label: "My Shop", path: "/settings", icon: Building2 },
  { label: "Sales Counter", path: "/team", icon: Users },
  { label: "Categories", path: "/categories", icon: Tags },
  { label: "Products", path: "/products", icon: Package },
  { label: "Inventory", path: "/inventory", icon: Boxes },
  { label: "Sales", path: "/sales", icon: ShoppingCart },
  { label: "Purchases", path: "/purchases", icon: ShoppingBag },
  { label: "Customers", path: "/customers", icon: Users },
  { label: "Suppliers", path: "/suppliers", icon: Truck },
  { label: "Reports", path: "/reports", icon: ChartNoAxesCombined },
];

const salesCounterNavigation = [
  { label: "Sales Workspace", path: "/sales", icon: ShoppingCart },
];

function ProtectedRoute() {
  const { user } = useAuth();
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const navigationItems = user?.role_name === "super_admin"
    ? superAdminNavigation
    : user?.role_name === "sales_counter"
      ? salesCounterNavigation
      : shopAdminNavigation;

  const filteredNavigationItems = navigationItems.filter((item) =>
    item.label.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const openSearchResult = (path) => {
    navigate(path);
    setSearchQuery("");
    setSearchOpen(false);
  };
  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-icon"><Boxes size={25} /></div>
          <div className="brand-copy">
            <h2>STOCK-AURA<span>.</span></h2>
            <p>INVENTORY MANAGEMENT</p>
          </div>
          <button
            className="mobile-close"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-nav">
          <p className="nav-label">WORKSPACE</p>

          {(user?.role_name === "super_admin"
            ? superAdminNavigation
            : user?.role_name === "sales_counter"
              ? salesCounterNavigation
              : shopAdminNavigation
          ).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/dashboard"}
                className={({ isActive }) =>
                  `nav-item ${isActive ? "active" : ""}`
                }
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="user-avatar">
              {(user?.full_name || "U").charAt(0).toUpperCase()}
            </div>
            <div className="sidebar-user-info">
              <strong>{user?.full_name || "User"}</strong>
              <span>{user?.role_name?.replaceAll("_", " ")}</span>
            </div>
            <button title="Logout" onClick={handleLogout}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>
            <div>
              <p className="topbar-welcome">WORKSPACE</p>
              <h3>Business Management</h3>
            </div>
          </div>

          <div className="topbar-right">
            <div className="topbar-search-wrap">
  <div className="topbar-search">
    <Search size={17} />
    <input
      type="search"
      placeholder="Search modules..."
      value={searchQuery}
      onChange={(event) => {
        setSearchQuery(event.target.value);
        setSearchOpen(true);
      }}
      onFocus={() => setSearchOpen(true)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setSearchOpen(false);
          setSearchQuery("");
        }
        if (event.key === "Enter" && filteredNavigationItems.length > 0) {
          openSearchResult(filteredNavigationItems[0].path);
        }
      }}
      aria-label="Search modules"
    />
    <kbd>Enter</kbd>
  </div>
  {searchOpen && searchQuery.trim() && (
    <div className="topbar-search-results">
      {filteredNavigationItems.length ? filteredNavigationItems.map((item) => {
        const Icon = item.icon;
        return (
          <button type="button" key={item.path} onClick={() => openSearchResult(item.path)}>
            <Icon size={17} />
            <span>{item.label}</span>
            <ArrowUpRight size={14} />
          </button>
        );
      }) : <p className="topbar-search-empty">No matching modules found.</p>}
    </div>
  )}
</div>

<div className="notification-container">
  <button
    type="button"
    className="notification-button"
    title="Notifications"
    aria-label="Open notifications"
    aria-expanded={notificationsOpen}
    onClick={() => {
      setNotificationsOpen((open) => !open);
      setSearchOpen(false);
    }}
  >
    <Bell size={19} />
  </button>
  {notificationsOpen && (
    <div className="notification-panel">
      <div className="notification-panel-heading">
        <strong>Notifications</strong>
        <button type="button" onClick={() => setNotificationsOpen(false)} aria-label="Close notifications">
          <X size={17} />
        </button>
      </div>
      <div className="notification-empty">
        <Bell size={25} />
        <strong>You're all caught up</strong>
        <p>There are no new notifications right now.</p>
      </div>
    </div>
  )}
</div>

            <div className="profile-container">
              <button
                className="profile-button"
                onClick={() => setProfileOpen(!profileOpen)}
              >
                <div className="user-avatar">
                  {(user?.full_name || "U").charAt(0).toUpperCase()}
                </div>
                <div className="profile-details">
                  <strong>{user?.full_name}</strong>
                  <span>{user?.role_name?.replaceAll("_", " ")}</span>
                </div>
                <ChevronDown size={16} />
              </button>

              {profileOpen && (
                <div className="profile-dropdown">
                  <div className="profile-dropdown-info">
                    <strong>{user?.full_name}</strong>
                    <span>{user?.email}</span>
                  </div>
                  <button onClick={handleLogout}>
                    <LogOut size={17} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="module-heading">
      <div>
        <span className="module-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && (
        <button className="primary-action" onClick={action.onClick}>
          <Plus size={18} /> {action.label}
        </button>
      )}
    </div>
  );
}

function StatCard({ title, value, change, icon: Icon, tone }) {
  return (
    <div className="stat-card">
      <div className="stat-card-top">
        <span>{title}</span>
        <div className={`stat-icon ${tone}`}><Icon size={20} /></div>
      </div>
      <h2>{value}</h2>
      <p><TrendingUp size={14} /> {change}</p>
    </div>
  );
}

function Dashboard() {
  const stats = [
    { title: "Total Revenue", value: "â‚¹4,85,250", change: "+12.8% this month", icon: Wallet, tone: "blue" },
    { title: "Total Products", value: "1,248", change: "+8 new products", icon: Package, tone: "purple" },
    { title: "Total Orders", value: "856", change: "+18.2% this month", icon: ShoppingCart, tone: "green" },
    { title: "Low Stock Items", value: "24", change: "Needs attention", icon: AlertTriangle, tone: "orange" },
  ];

  const activities = [
    ["New sale completed", "Invoice #SAL-1024", "â‚¹12,500", "Today"],
    ["New purchase recorded", "Purchase #PUR-0088", "â‚¹28,000", "Today"],
    ["Product stock updated", "Wireless Keyboard", "120 units", "Yesterday"],
    ["New customer added", "Rahul Sharma", "Customer", "Yesterday"],
  ];

  return (
    <>
      <PageHeading
        eyebrow="YOUR BUSINESS AT A GLANCE"
        title="Dashboard Overview"
        description="Monitor your business performance and daily operations."
      />

      {/* STATISTICS CARDS */}
      <div className="stats-grid">
        {stats.map((item) => (
          <StatCard key={item.title} {...item} />
        ))}
      </div>

      {/* ANALYTICS CHARTS */}
      <div className="charts-grid">
        <section className="chart-panel">
          <div className="chart-panel-heading">
            <span className="module-eyebrow">FINANCIAL PERFORMANCE</span>
            <h3>Revenue vs Purchases</h3>
            <p>Monthly business performance.</p>
          </div>
          <div className="chart-container">
            <RevenueChart />
          </div>
        </section>

        <section className="chart-panel">
          <div className="chart-panel-heading">
            <span className="module-eyebrow">INVENTORY ANALYTICS</span>
            <h3>Inventory Distribution</h3>
            <p>Current stock availability.</p>
          </div>
          <div className="chart-container">
            <InventoryChart />
          </div>
        </section>

        <section className="chart-panel">
          <div className="chart-panel-heading">
            <span className="module-eyebrow">PRODUCT ANALYTICS</span>
            <h3>Top Selling Products</h3>
            <p>Best performing products by units sold.</p>
          </div>
          <div className="chart-container">
            <ProductSalesChart />
          </div>
        </section>

        <section className="chart-panel">
          <div className="chart-panel-heading">
            <span className="module-eyebrow">SALES ANALYTICS</span>
            <h3>Sales Distribution</h3>
            <p>Sales contribution by category.</p>
          </div>
          <div className="chart-container">
            <SalesDistributionChart />
          </div>
        </section>
      </div>

      {/* STOCK MONITORING */}
      <section className="panel stock-panel">
        <div className="panel-heading">
          <div>
            <span className="module-eyebrow">INVENTORY ALERTS</span>
            <h3>Stock Monitoring</h3>
            <p>Products that need attention.</p>
          </div>
        </div>

        {[
          ["Wireless Mouse", "5 units left", "low"],
          ["USB Type-C Cable", "8 units left", "low"],
          ["Laptop Stand", "12 units left", "medium"],
          ["Bluetooth Speaker", "3 units left", "low"],
        ].map(([name, stock, status]) => (
          <div className="stock-row" key={name}>
            <div className="stock-product-icon">
              <Package size={18} />
            </div>

            <div className="stock-product-info">
              <strong>{name}</strong>
              <span>{stock}</span>
            </div>

            <span className={`stock-status ${status}`}>
              {status}
            </span>
          </div>
        ))}
      </section>

      {/* RECENT ACTIVITY */}
      <section className="panel activity-panel">
        <div className="panel-heading">
          <div>
            <span className="module-eyebrow">LATEST UPDATES</span>
            <h3>Recent Activity</h3>
            <p>Recent transactions and business updates.</p>
          </div>

          <button
            className="text-action"
            onClick={() => window.location.href = "/sales"}
          >
            View sales <ArrowUpRight size={16} />
          </button>
        </div>

        <div className="table-scroll">
          <table className="sa-table">
            <thead>
              <tr>
                <th>ACTIVITY</th>
                <th>REFERENCE</th>
                <th>DETAILS</th>
                <th>DATE</th>
              </tr>
            </thead>

            <tbody>
              {activities.map((row) => (
                <tr key={row[1]}>
                  <td>{row[0]}</td>
                  <td>{row[1]}</td>
                  <td>{row[2]}</td>
                  <td>{row[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

const moduleConfig = {
  organizations: {
    eyebrow: "BUSINESS MANAGEMENT",
    title: "Organizations",
    description: "Manage organizations and their business accounts.",
    button: "Add Organization",
    stats: [["Total Organizations", "12"], ["Active Organizations", "10"], ["Inactive", "2"]],
    columns: ["ORGANIZATION", "CONTACT PERSON", "EMAIL", "STATUS"],
    rows: [
      ["Aarav Retail", "Aarav Sharma", "admin@aarav.com", "Active"],
      ["Urban Mart", "Priya Verma", "admin@urbanmart.com", "Active"],
      ["Smart Bazaar", "Rohit Jain", "admin@smartbazaar.com", "Inactive"],
    ],
  },
  products: {
    eyebrow: "PRODUCT CATALOG",
    title: "Products",
    description: "Create, organize and manage your product catalog.",
    button: "Add Product",
    stats: [["Total Products", "1,248"], ["Active Products", "1,210"], ["Categories", "36"]],
    columns: ["PRODUCT", "SKU", "CATEGORY", "PRICE", "STATUS"],
    rows: [
      ["Wireless Mouse", "PRD-001", "Electronics", "â‚¹599", "Active"],
      ["USB Type-C Cable", "PRD-002", "Accessories", "â‚¹249", "Active"],
      ["Laptop Stand", "PRD-003", "Accessories", "â‚¹899", "Active"],
    ],
  },
  inventory: {
    eyebrow: "STOCK CONTROL",
    title: "Inventory",
    description: "Track stock levels, availability and inventory movements.",
    button: "Adjust Stock",
    stats: [["Total Stock Items", "1,248"], ["Low Stock", "24"], ["Out of Stock", "6"]],
    columns: ["PRODUCT", "SKU", "AVAILABLE", "MINIMUM STOCK", "STATUS"],
    rows: [
      ["Wireless Mouse", "PRD-001", "5", "20", "Low Stock"],
      ["USB Type-C Cable", "PRD-002", "8", "25", "Low Stock"],
      ["Laptop Stand", "PRD-003", "120", "20", "In Stock"],
    ],
  },
  sales: {
    eyebrow: "SALES MANAGEMENT",
    title: "Sales",
    description: "Manage sales transactions, invoices and customer orders.",
    button: "Create Sale",
    stats: [["Total Sales", "856"], ["Today's Sales", "28"], ["Sales Revenue", "â‚¹4,85,250"]],
    columns: ["INVOICE", "CUSTOMER", "DATE", "AMOUNT", "STATUS"],
    rows: [
      ["SAL-1024", "Rahul Sharma", "30 Dec 2026", "â‚¹12,500", "Completed"],
      ["SAL-1023", "Neha Gupta", "30 Dec 2026", "â‚¹4,800", "Completed"],
      ["SAL-1022", "Amit Patel", "29 Dec 2026", "â‚¹8,250", "Pending"],
    ],
  },
  purchases: {
    eyebrow: "PURCHASE MANAGEMENT",
    title: "Purchases",
    description: "Manage supplier purchases, purchase orders and bills.",
    button: "Create Purchase",
    stats: [["Total Purchases", "325"], ["Pending Orders", "12"], ["Purchase Amount", "â‚¹2,45,800"]],
    columns: ["PURCHASE ID", "SUPPLIER", "DATE", "AMOUNT", "STATUS"],
    rows: [
      ["PUR-0088", "Tech Supplies", "30 Dec 2026", "â‚¹28,000", "Received"],
      ["PUR-0087", "Global Traders", "29 Dec 2026", "â‚¹16,500", "Pending"],
      ["PUR-0086", "Prime Distributors", "28 Dec 2026", "â‚¹32,000", "Received"],
    ],
  },
  customers: {
    eyebrow: "CUSTOMER DIRECTORY",
    title: "Customers",
    description: "Manage customer profiles and purchase relationships.",
    button: "Add Customer",
    stats: [["Total Customers", "582"], ["New This Month", "42"], ["Active Customers", "510"]],
    columns: ["CUSTOMER", "PHONE", "EMAIL", "TOTAL ORDERS", "STATUS"],
    rows: [
      ["Rahul Sharma", "9876543210", "rahul@email.com", "12", "Active"],
      ["Neha Gupta", "9876543211", "neha@email.com", "8", "Active"],
      ["Amit Patel", "9876543212", "amit@email.com", "3", "Active"],
    ],
  },
  suppliers: {
    eyebrow: "SUPPLIER DIRECTORY",
    title: "Suppliers",
    description: "Manage supplier information and purchasing relationships.",
    button: "Add Supplier",
    stats: [["Total Suppliers", "48"], ["Active Suppliers", "44"], ["Pending Payments", "6"]],
    columns: ["SUPPLIER", "CONTACT PERSON", "PHONE", "EMAIL", "STATUS"],
    rows: [
      ["Tech Supplies", "Karan Mehta", "9876500001", "tech@email.com", "Active"],
      ["Global Traders", "Simran Kaur", "9876500002", "global@email.com", "Active"],
      ["Prime Distributors", "Vikas Shah", "9876500003", "prime@email.com", "Active"],
    ],
  },
  reports: {
    eyebrow: "BUSINESS ANALYTICS",
    title: "Reports",
    description: "Review business performance and operational reports.",
    button: "Export Report",
    stats: [["Sales Report", "Available"], ["Inventory Report", "Available"], ["Purchase Report", "Available"]],
    columns: ["REPORT", "DESCRIPTION", "PERIOD", "ACTION"],
    rows: [
      ["Sales Summary", "Revenue and sales transactions", "This Month", "View"],
      ["Inventory Report", "Stock availability and valuation", "Current", "View"],
      ["Purchase Report", "Supplier purchases and payments", "This Month", "View"],
    ],
  },
  settings: {
    eyebrow: "CONFIGURATION",
    title: "Settings",
    description: "Manage your workspace preferences and account settings.",
    button: null,
    stats: [["Workspace", "STOCK-AURA"], ["Account", "Active"], ["Access", "Role Based"]],
    columns: ["SETTING", "DESCRIPTION", "CURRENT VALUE"],
    rows: [
      ["Business Profile", "Organization details", "Not configured"],
      ["User Management", "Manage user access", "Available"],
      ["Notifications", "System notification preferences", "Enabled"],
      ["Security", "Account and password settings", "Available"],
    ],
  },
};

function ModulePage({ moduleKey }) {
  const config = moduleConfig[moduleKey];
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState(config.rows);
  const [showForm, setShowForm] = useState(false);
  const [newName, setNewName] = useState("");

  const filteredRows = records.filter((row) =>
    row.join(" ").toLowerCase().includes(search.toLowerCase())
  );

  const addRecord = (e) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const newRow = config.columns.map((_, index) =>
      index === 0 ? newName : index === config.columns.length - 1 ? "Active" : "â€”"
    );

    setRecords((previous) => [newRow, ...previous]);
    setNewName("");
    setShowForm(false);
  };

  const handleAction = () => {
    if (moduleKey === "reports") {
      window.print();
      return;
    }
    if (moduleKey === "settings") {
      setShowForm(true);
      return;
    }
    setShowForm(true);
  };

  return (
    <>
      <PageHeading
        eyebrow={config.eyebrow}
        title={config.title}
        description={config.description}
        action={config.button ? { label: config.button, onClick: handleAction } : null}
      />

      <div className="module-stats-grid">
        {config.stats.map(([label, value]) => (
          <div className="module-stat-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <section className="panel module-table-panel">
        <div className="module-table-toolbar">
          <div>
            <h3>{config.title} List</h3>
            <p>{filteredRows.length} records found</p>
          </div>
          <div className="module-search">
            <Search size={17} />
            <input
              placeholder={`Search ${config.title.toLowerCase()}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {showForm && (
          <form className="sa-inline-form" onSubmit={addRecord}>
            <input
              autoFocus
              placeholder={`Enter ${config.title.toLowerCase()} name`}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button type="submit" className="primary-action">Save</button>
            <button
              type="button"
              className="secondary-action"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
          </form>
        )}

        <div className="table-scroll">
          <table className="sa-table">
            <thead>
              <tr>{config.columns.map((col) => <th key={col}>{col}</th>)}</tr>
            </thead>
            <tbody>
              {filteredRows.length ? filteredRows.map((row, index) => (
                <tr key={`${row[0]}-${index}`}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>
                      {cellIndex === row.length - 1 &&
                      ["Active", "Inactive", "Completed", "Pending", "Received", "In Stock", "Low Stock"].includes(cell)
                        ? <span className={`sa-status ${cell.toLowerCase().replaceAll(" ", "-")}`}>{cell}</span>
                        : cell}
                    </td>
                  ))}
                </tr>
              )) : (
                <tr><td colSpan={config.columns.length} className="empty-state">
                  No matching records found.
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function NotFound() {
  return (
    <div className="panel not-found">
      <h2>Page not found</h2>
      <p>The page you are looking for does not exist.</p>
    </div>
  );
}

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) return <div style={{minHeight:"100vh",display:"grid",placeItems:"center",color:"#4580b8",fontWeight:700}}>Loading STOCK-AURA...</div>;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route path="/complete-registration" element={<CompleteRegistration />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route
            path="/dashboard"
            element={
              user?.role_name === "organization_admin"
                ? <ShopAdminDashboard />
                : user?.role_name === "sales_counter"
                  ? <Navigate to="/sales" replace />
                  : <DashboardPage />
            }
          />
          <Route path="/organizations" element={<OrganizationsPage />} />
          <Route path="/admins" element={user?.role_name === "super_admin" ? <AdminManagement /> : <Navigate to="/dashboard" replace />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/sales" element={user?.role_name === "sales_counter" ? <SalesCounterPage /> : <OperationsPage module="sales" />} />
          <Route path="/purchases" element={<OperationsPage module="purchases" />} />
          <Route path="/customers" element={<OperationsPage module="customers" />} />
          <Route path="/suppliers" element={<OperationsPage module="suppliers" />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route
            path="/settings"
            element={
              user?.role_name === "organization_admin"
                ? <MyShopPage />
                : user?.role_name === "super_admin"
                  ? <SettingsCenter />
                  : <Navigate to="/dashboard" replace />
            }
          />
          <Route path="/team" element={user?.role_name === "organization_admin" ? <TeamManagement /> : <Navigate to="/dashboard" replace />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
