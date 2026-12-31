import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search, ShoppingCart, Plus, Minus, Trash2, RefreshCw,
  Package, Tags, Receipt, CreditCard, Banknote, Smartphone,
  ChevronRight, X, CheckCircle2
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import "./SalesCounterPage.css";

const API = `${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/v1`;

const money = value =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value || 0));

const loadRazorpayScript = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(true);

    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );

    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("Unable to load Razorpay checkout.")),
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => reject(new Error("Unable to load Razorpay checkout."));
    document.body.appendChild(script);
  });

export default function SalesCounterPage() {
  const { user } = useAuth();
  const { notify } = useNotifications();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [recentSales, setRecentSales] = useState([]);
  const [cart, setCart] = useState({});
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [discount, setDiscount] = useState("0");
  const [customerId, setCustomerId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  const request = useCallback(async (url, options = {}) => {
    const token = localStorage.getItem("stockAuraToken");
    const response = await fetch(`${API}${url}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = data.detail;
      throw new Error(
        typeof detail === "string" ? detail : "Request failed. Please try again."
      );
    }
    return data;
  }, []);

  const loadWorkspace = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setLoadError("");

    try {
      const [categoryData, productData, salesData] = await Promise.all([
        request("/categories/?page=1&page_size=100&is_active=true"),
        request("/products/?page=1&page_size=100&is_active=true"),
        request("/sales/?page=1&limit=8")
      ]);

      setCategories(categoryData.items || []);
      setProducts(productData.items || []);
      setRecentSales(salesData.items || []);
    } catch (error) {
      setLoadError(error.message);
      notify.error(error.message);
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [request, notify]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter(product => {
      const categoryMatch =
        activeCategory === "all" ||
        String(product.category_id) === String(activeCategory);
      const searchMatch =
        !term ||
        [product.name, product.sku, product.barcode]
          .some(value => String(value || "").toLowerCase().includes(term));
      return categoryMatch && searchMatch;
    });
  }, [products, activeCategory, search]);

  const cartItems = useMemo(() => Object.values(cart), [cart]);

  const totals = useMemo(() => {
    const subtotal = cartItems.reduce(
      (sum, item) => sum + Number(item.selling_price || 0) * item.cartQuantity,
      0
    );
    const tax = cartItems.reduce(
      (sum, item) =>
        sum +
        Number(item.selling_price || 0) *
        item.cartQuantity *
        Number(item.tax_rate || 0) / 100,
      0
    );
    const beforeDiscount = subtotal + tax;
    const discountValue = Math.min(
      Math.max(Number(discount) || 0, 0),
      beforeDiscount
    );
    return {
      subtotal,
      tax,
      discount: discountValue,
      total: beforeDiscount - discountValue
    };
  }, [cartItems, discount]);

  const addToCart = product => {
    if (Number(product.quantity || 0) <= 0) {
      notify.warning("This product is out of stock.");
      return;
    }

    setCart(current => {
      const existing = current[product.id];
      const nextQuantity = (existing?.cartQuantity || 0) + 1;

      if (nextQuantity > Number(product.quantity || 0)) {
        notify.warning(`Only ${product.quantity} ${product.unit || "units"} available.`);
        return current;
      }

      return {
        ...current,
        [product.id]: { ...product, cartQuantity: nextQuantity }
      };
    });
  };

  const changeQuantity = (productId, change) => {
    setCart(current => {
      const item = current[productId];
      if (!item) return current;

      const nextQuantity = item.cartQuantity + change;
      if (nextQuantity <= 0) {
        const next = { ...current };
        delete next[productId];
        return next;
      }

      if (nextQuantity > Number(item.quantity || 0)) {
        notify.warning(`Only ${item.quantity} ${item.unit || "units"} available.`);
        return current;
      }

      return {
        ...current,
        [productId]: { ...item, cartQuantity: nextQuantity }
      };
    });
  };

  const removeFromCart = productId => {
    setCart(current => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
  };

  const clearCart = () => {
    setCart({});
    setDiscount("0");
    setCustomerId("");
  };

  const refreshAfterSale = async () => {
    clearCart();
    await loadWorkspace(false);
  };

  const startRazorpayCheckout = async sale => {
    await loadRazorpayScript();

    const order = await request("/payments/create-order", {
      method: "POST",
      body: JSON.stringify({ sale_id: sale.id })
    });

    if (!order?.order_id || !order?.key_id) {
      throw new Error("Razorpay order details were not returned.");
    }

    const checkout = new window.Razorpay({
      key: order.key_id,
      amount: order.amount,
      currency: order.currency,
      name: "STOCK-AURA",
      description: `Invoice ${sale.invoice_number || sale.id}`,
      order_id: order.order_id,
      handler: async response => {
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

          notify.success("Payment received and invoice marked as paid.");
          await loadWorkspace(false);
        } catch (error) {
          notify.error(error.message);
          await loadWorkspace(false);
        }
      },
      modal: {
        ondismiss: async () => {
          notify.warning("Checkout closed. The invoice remains unpaid.");
          await loadWorkspace(false);
        }
      }
    });

    checkout.on("payment.failed", async response => {
      try {
        await request("/payments/failed", {
          method: "POST",
          body: JSON.stringify({ razorpay_order_id: order.order_id })
        });
      } catch (error) {
        console.error("Could not record payment failure:", error);
      }

      notify.error(response?.error?.description || "Razorpay payment failed.");
      await loadWorkspace(false);
    });

    checkout.open();
  };

  const handleCheckout = async () => {
    if (!cartItems.length) {
      notify.warning("Add at least one product to the cart.");
      return;
    }

    if (Number(discount) < 0 || Number(discount) > totals.subtotal + totals.tax) {
      notify.error("Enter a valid discount amount.");
      return;
    }

    setCheckoutLoading(true);

    try {
      const payload = {
        items: cartItems.map(item => ({
          product_id: item.id,
          quantity: item.cartQuantity,
          unit_price: Number(item.selling_price),
          tax_rate: Number(item.tax_rate || 0)
        })),
        discount_amount: Number(discount || 0),
        payment_method: paymentMethod,
        payment_status: paymentMethod === "Razorpay" ? "unpaid" : "paid"
      };

      if (customerId.trim()) {
        const parsedCustomerId = Number(customerId);
        if (!Number.isInteger(parsedCustomerId) || parsedCustomerId <= 0) {
          throw new Error("Customer ID must be a valid positive number.");
        }
        payload.customer_id = parsedCustomerId;
      }

      const sale = await request("/sales/", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      if (!sale?.id) {
        throw new Error("Sale was created, but the invoice ID was not returned.");
      }

      clearCart();
      await loadWorkspace(false);

      if (paymentMethod === "Razorpay") {
        notify.info("Invoice created. Opening secure payment checkout.");
        try {
          await startRazorpayCheckout(sale);
        } catch (paymentError) {
          notify.error(
            `${paymentError.message} Invoice ${sale.invoice_number || sale.id} remains unpaid.`
          );
        }
      } else {
        notify.success(`Sale completed. Invoice ${sale.invoice_number || sale.id}.`);
      }
    } catch (error) {
      notify.error(error.message);
    } finally {
      setCheckoutLoading(false);
    }
  };

  const categoryName = categoryId => {
    const category = categories.find(item => String(item.id) === String(categoryId));
    return category?.name || category?.title || "Uncategorized";
  };

  if (loading) {
    return (
      <div className="sc-loading">
        <RefreshCw className="sc-spin" size={24} />
        <span>Loading your shop catalogue...</span>
      </div>
    );
  }

  return (
    <main className="sc-page">
      <header className="sc-heading">
        <div>
          <span className="sc-eyebrow">POINT OF SALE</span>
          <h1>Sales Counter</h1>
          <p>Choose products from your shop catalogue and create an invoice.</p>
        </div>
        <button className="sc-refresh" onClick={() => loadWorkspace()} disabled={loading}>
          <RefreshCw size={16} /> Refresh
        </button>
      </header>

      <div className="sc-shop-strip">
        <div className="sc-shop-avatar"><ShoppingCart size={20} /></div>
        <div>
          <strong>{user?.organization_name || user?.organization?.name || "Your Organization"}</strong>
          <span>Signed in as {user?.full_name || user?.username || "Sales Counter"}</span>
        </div>
        <div className="sc-strip-stats">
          <span><Package size={15} /> {products.length} products</span>
          <span><Tags size={15} /> {categories.length} categories</span>
        </div>
      </div>

      {loadError && (
        <div className="sc-error">
          <span>{loadError}</span>
          <button onClick={() => loadWorkspace()}>Try again</button>
        </div>
      )}

      <div className="sc-workspace">
        <section className="sc-catalog">
          <div className="sc-section-heading">
            <div>
              <h2>Product catalogue</h2>
              <p>Select a category or search for a product.</p>
            </div>
            <span className="sc-result-count">{visibleProducts.length} items</span>
          </div>

          <div className="sc-search">
            <Search size={18} />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search product name, SKU or barcode..."
            />
            {search && (
              <button onClick={() => setSearch("")} aria-label="Clear search">
                <X size={16} />
              </button>
            )}
          </div>

          <div className="sc-category-list">
            <button
              className={activeCategory === "all" ? "active" : ""}
              onClick={() => setActiveCategory("all")}
            >
              All products <span>{products.length}</span>
            </button>
            {categories.map(category => (
              <button
                key={category.id}
                className={String(activeCategory) === String(category.id) ? "active" : ""}
                onClick={() => setActiveCategory(String(category.id))}
              >
                {category.name || category.title}
                <span>
                  {products.filter(product => String(product.category_id) === String(category.id)).length}
                </span>
              </button>
            ))}
          </div>

          {visibleProducts.length ? (
            <div className="sc-product-grid">
              {visibleProducts.map(product => {
                const inCart = cart[product.id]?.cartQuantity || 0;
                const stock = Number(product.quantity || 0);
                return (
                  <article className={`sc-product-card ${stock <= 0 ? "out-of-stock" : ""}`} key={product.id}>
                    <div className="sc-product-visual">
                      <span>{product.emoji || "??"}</span>
                      {inCart > 0 && <b>{inCart} in cart</b>}
                    </div>
                    <div className="sc-product-info">
                      <span className="sc-product-category">{categoryName(product.category_id)}</span>
                      <h3>{product.name}</h3>
                      <span className="sc-product-sku">SKU: {product.sku}</span>
                      <div className="sc-product-bottom">
                        <div>
                          <strong>{money(product.selling_price)}</strong>
                          <small>{Number(product.tax_rate || 0)}% tax ? {stock} {product.unit || "units"} left</small>
                        </div>
                        <button
                          onClick={() => addToCart(product)}
                          disabled={stock <= 0 || inCart >= stock}
                          aria-label={`Add ${product.name} to cart`}
                        >
                          <Plus size={17} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="sc-empty-products">
              <Package size={34} />
              <strong>No products found</strong>
              <span>Try another category or search term.</span>
            </div>
          )}
        </section>

        <aside className="sc-cart-panel">
          <div className="sc-cart-heading">
            <div className="sc-cart-icon"><ShoppingCart size={19} /></div>
            <div>
              <h2>Current order</h2>
              <p>{cartItems.reduce((sum, item) => sum + item.cartQuantity, 0)} items in cart</p>
            </div>
            {cartItems.length > 0 && (
              <button className="sc-clear" onClick={clearCart}>Clear</button>
            )}
          </div>

          <div className="sc-cart-items">
            {cartItems.length ? cartItems.map(item => (
              <div className="sc-cart-item" key={item.id}>
                <div className="sc-cart-emoji">{item.emoji || "??"}</div>
                <div className="sc-cart-product">
                  <strong>{item.name}</strong>
                  <span>{money(item.selling_price)} ? {item.cartQuantity}</span>
                  <div className="sc-quantity">
                    <button onClick={() => changeQuantity(item.id, -1)} aria-label="Decrease quantity">
                      <Minus size={13} />
                    </button>
                    <b>{item.cartQuantity}</b>
                    <button
                      onClick={() => changeQuantity(item.id, 1)}
                      disabled={item.cartQuantity >= Number(item.quantity || 0)}
                      aria-label="Increase quantity"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
                <div className="sc-cart-line-total">
                  <strong>{money(Number(item.selling_price) * item.cartQuantity)}</strong>
                  <button onClick={() => removeFromCart(item.id)} aria-label="Remove product">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            )) : (
              <div className="sc-empty-cart">
                <div><ShoppingCart size={28} /></div>
                <strong>Your cart is empty</strong>
                <span>Add products from the catalogue to start a sale.</span>
              </div>
            )}
          </div>

          <div className="sc-checkout-fields">
            <label>
              Customer ID <span>(optional)</span>
              <input
                value={customerId}
                onChange={event => setCustomerId(event.target.value)}
                placeholder="Enter existing customer ID"
                inputMode="numeric"
              />
            </label>
            <label>
              Discount amount (?)
              <input
                type="number"
                min="0"
                max={totals.subtotal + totals.tax}
                step="0.01"
                value={discount}
                onChange={event => setDiscount(event.target.value)}
              />
            </label>
            <div className="sc-payment-label">Payment method</div>
            <div className="sc-payment-options">
              {[
                { value: "Cash", label: "Cash", icon: Banknote },
                { value: "UPI", label: "UPI", icon: Smartphone },
                { value: "Card", label: "Card", icon: CreditCard },
                { value: "Razorpay", label: "Online", icon: Receipt }
              ].map(option => {
                const Icon = option.icon;
                return (
                  <button
                    type="button"
                    key={option.value}
                    className={paymentMethod === option.value ? "selected" : ""}
                    onClick={() => setPaymentMethod(option.value)}
                  >
                    <Icon size={16} />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sc-totals">
            <div><span>Subtotal</span><strong>{money(totals.subtotal)}</strong></div>
            <div><span>Tax</span><strong>{money(totals.tax)}</strong></div>
            <div><span>Discount</span><strong>? {money(totals.discount)}</strong></div>
            <div className="sc-grand-total"><span>Total payable</span><strong>{money(totals.total)}</strong></div>
          </div>

          <button
            className="sc-checkout-button"
            onClick={handleCheckout}
            disabled={!cartItems.length || checkoutLoading}
          >
            {checkoutLoading ? (
              <><RefreshCw className="sc-spin" size={17} /> Processing...</>
            ) : (
              <><CheckCircle2 size={18} /> Complete sale <ChevronRight size={18} /></>
            )}
          </button>
          <p className="sc-secure-note">Stock availability is rechecked by the server at checkout.</p>
        </aside>
      </div>

      <section className="sc-recent">
        <div className="sc-section-heading">
          <div>
            <h2>Recent invoices</h2>
            <p>Your latest sales from this organization.</p>
          </div>
          <button className="sc-refresh" onClick={() => loadWorkspace(false)}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        {recentSales.length ? (
          <div className="sc-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Date</th>
                  <th>Payment method</th>
                  <th>Payment status</th>
                  <th className="right">Total</th>
                </tr>
              </thead>
              <tbody>
                {recentSales.map(sale => (
                  <tr key={sale.id}>
                    <td><strong>{sale.invoice_number || `#${sale.id}`}</strong></td>
                    <td>{sale.created_at ? new Date(sale.created_at).toLocaleString("en-IN") : "?"}</td>
                    <td>{sale.payment_method || "?"}</td>
                    <td>
                      <span className={`sc-status ${String(sale.payment_status).toLowerCase()}`}>
                        {sale.payment_status || "?"}
                      </span>
                    </td>
                    <td className="right"><strong>{money(sale.total_amount)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="sc-no-sales">No invoices have been created yet.</div>
        )}
      </section>
    </main>
  );
}
