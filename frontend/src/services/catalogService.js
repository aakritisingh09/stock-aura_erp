const API_BASE =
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
  getOrganizationProfile: (id) => request(`/organizations/${id}/profile`),
  getOrganization: (id) => request(`/organizations/${id}`),
  updateOrganization: (id, data) => request(`/organizations/${id}`, {
    method: "PUT", body: JSON.stringify(data),
  }),
  deactivateOrganization: (id) => request(`/organizations/${id}/deactivate`, {
    method: "PATCH",
  }),
};
