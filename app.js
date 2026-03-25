const STORAGE_KEYS = {
  menu: "family-order-menu-v1",
  orders: "family-order-orders-v1",
  auth: "family-order-auth-v1"
};

const defaultMenu = [
  { id: "m1", name: "红烧肉", category: "热菜", price: 48, desc: "肥瘦相间，咸甜下饭", available: true },
  { id: "m2", name: "番茄炒蛋", category: "热菜", price: 22, desc: "家常经典", available: true },
  { id: "m3", name: "蒜蓉西兰花", category: "素菜", price: 18, desc: "清爽少油", available: true },
  { id: "m4", name: "紫菜蛋花汤", category: "汤类", price: 16, desc: "暖胃清淡", available: true },
  { id: "m5", name: "可乐", category: "饮品", price: 8, desc: "冰镇", available: true }
];

const state = {
  activeTab: "family",
  menu: loadData(STORAGE_KEYS.menu, defaultMenu),
  orders: loadData(STORAGE_KEYS.orders, []),
  cart: [],
  auth: loadData(STORAGE_KEYS.auth, {
    chefLoggedIn: false,
    adminLoggedIn: false,
    pins: {
      chef: "1688",
      admin: "9999"
    }
  })
};

function loadData(key, fallback) {
  const raw = localStorage.getItem(key);
  if (!raw) {
    return JSON.parse(JSON.stringify(fallback));
  }
  try {
    return JSON.parse(raw);
  } catch {
    return JSON.parse(JSON.stringify(fallback));
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEYS.menu, JSON.stringify(state.menu));
  localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(state.orders));
  localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(state.auth));
}

function yuan(value) {
  return `¥${Number(value).toFixed(0)}`;
}

function byStatus(a, b) {
  const score = { pending: 1, cooking: 2, done: 3 };
  return score[a.status] - score[b.status] || b.createdAt - a.createdAt;
}

function getAvailableMenu() {
  return state.menu.filter((item) => item.available);
}

function init() {
  bindTabs();
  tickClock();
  setInterval(tickClock, 1000);
  renderActiveTab();
}

function tickClock() {
  const el = document.getElementById("clock");
  if (el) {
    const now = new Date();
    el.textContent = now.toLocaleString("zh-CN", { hour12: false });
  }
}

function bindTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextTab = btn.dataset.tab;
      if (!nextTab) return;

      state.activeTab = nextTab;
      document.querySelectorAll(".tab-btn").forEach((node) => node.classList.remove("active"));
      btn.classList.add("active");

      document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.remove("active"));
      document.getElementById(nextTab).classList.add("active");

      renderActiveTab();
    });
  });
}

function renderActiveTab() {
  if (state.activeTab === "family") {
    renderFamily();
    return;
  }
  if (state.activeTab === "chef") {
    if (!state.auth.chefLoggedIn) {
      renderAuthGate("chef");
      return;
    }
    renderChef();
    return;
  }

  if (!state.auth.adminLoggedIn) {
    renderAuthGate("admin");
    return;
  }
  renderAdmin();
}

function renderAuthGate(role) {
  const roleName = role === "chef" ? "厨师" : "管理员";
  const rolePanel = document.getElementById(role);
  if (!rolePanel) return;

  rolePanel.innerHTML = `
    <article class="card auth-card">
      <h2>${roleName}身份验证</h2>
      <p class="item-meta">请输入${roleName}口令后进入。默认口令：${role === "chef" ? "1688" : "9999"}</p>
      <div class="auth-form">
        <label>
          ${roleName}口令
          <input id="auth-pin-input" type="password" maxlength="30" placeholder="请输入口令" />
        </label>
        <div class="item-actions">
          <button class="btn primary" id="auth-login-btn">进入${roleName}页面</button>
        </div>
      </div>
    </article>
  `;

  const input = rolePanel.querySelector("#auth-pin-input");
  const loginBtn = rolePanel.querySelector("#auth-login-btn");
  const tryLogin = () => loginRole(role, input.value);

  loginBtn.addEventListener("click", tryLogin);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      tryLogin();
    }
  });
}

function loginRole(role, pin) {
  const expected = role === "chef" ? state.auth.pins.chef : state.auth.pins.admin;
  if (pin !== expected) {
    alert("口令错误，请重试");
    return;
  }

  if (role === "chef") {
    state.auth.chefLoggedIn = true;
  } else {
    state.auth.adminLoggedIn = true;
  }

  saveData();
  renderActiveTab();
}

function logoutRole(role) {
  if (role === "chef") {
    state.auth.chefLoggedIn = false;
  } else {
    state.auth.adminLoggedIn = false;
  }
  saveData();
  renderActiveTab();
}

function renderFamily() {
  const panel = document.getElementById("family");
  panel.innerHTML = document.getElementById("family-template").innerHTML;

  const categoryFilter = panel.querySelector("#family-category-filter");
  const categories = ["全部", ...new Set(getAvailableMenu().map((item) => item.category))];
  categoryFilter.innerHTML = categories.map((cat) => `<option value="${cat}">${cat}</option>`).join("");

  categoryFilter.addEventListener("change", () => {
    renderFamilyMenuList(categoryFilter.value);
  });

  panel.querySelector("#submit-order").addEventListener("click", submitOrder);

  renderFamilyMenuList("全部");
  renderCart();
}

function renderFamilyMenuList(category) {
  const list = document.getElementById("family-menu-list");
  const data = getAvailableMenu().filter((item) => category === "全部" || item.category === category);

  if (!data.length) {
    list.innerHTML = '<div class="empty">当前分类暂无可点菜品</div>';
    return;
  }

  list.innerHTML = data
    .map(
      (item) => `
      <div class="item-row">
        <div class="item-head">
          <strong>${item.name}</strong>
          <span>${yuan(item.price)}</span>
        </div>
        <div class="item-meta">${item.category} · ${item.desc || "无简介"}</div>
        <div class="item-actions">
          <button class="btn primary" data-add-id="${item.id}">加入订单</button>
        </div>
      </div>
    `
    )
    .join("");

  list.querySelectorAll("[data-add-id]").forEach((btn) => {
    btn.addEventListener("click", () => addToCart(btn.dataset.addId));
  });
}

function addToCart(menuId) {
  const target = state.menu.find((item) => item.id === menuId && item.available);
  if (!target) return;

  const inCart = state.cart.find((item) => item.menuId === menuId);
  if (inCart) {
    inCart.qty += 1;
  } else {
    state.cart.push({ menuId, qty: 1 });
  }
  renderCart();
}

function renderCart() {
  const list = document.getElementById("cart-list");
  const totalEl = document.getElementById("cart-total");
  if (!list || !totalEl) return;

  if (!state.cart.length) {
    list.innerHTML = '<div class="empty">还没有选择菜品</div>';
    totalEl.textContent = yuan(0);
    return;
  }

  const rows = state.cart
    .map((line) => {
      const menu = state.menu.find((item) => item.id === line.menuId);
      if (!menu) return "";
      return `
      <div class="item-row">
        <div class="item-head">
          <strong>${menu.name}</strong>
          <span>${yuan(menu.price * line.qty)}</span>
        </div>
        <div class="item-actions">
          <button class="btn ghost" data-minus-id="${line.menuId}">-</button>
          <span>数量 ${line.qty}</span>
          <button class="btn ghost" data-plus-id="${line.menuId}">+</button>
          <button class="btn danger" data-remove-id="${line.menuId}">移除</button>
        </div>
      </div>
      `;
    })
    .join("");

  list.innerHTML = rows;

  list.querySelectorAll("[data-minus-id]").forEach((btn) => {
    btn.addEventListener("click", () => changeQty(btn.dataset.minusId, -1));
  });
  list.querySelectorAll("[data-plus-id]").forEach((btn) => {
    btn.addEventListener("click", () => changeQty(btn.dataset.plusId, 1));
  });
  list.querySelectorAll("[data-remove-id]").forEach((btn) => {
    btn.addEventListener("click", () => removeFromCart(btn.dataset.removeId));
  });

  const total = state.cart.reduce((sum, line) => {
    const menu = state.menu.find((item) => item.id === line.menuId);
    return sum + (menu ? menu.price * line.qty : 0);
  }, 0);
  totalEl.textContent = yuan(total);
}

function changeQty(menuId, delta) {
  const target = state.cart.find((line) => line.menuId === menuId);
  if (!target) return;
  target.qty += delta;
  if (target.qty <= 0) {
    state.cart = state.cart.filter((line) => line.menuId !== menuId);
  }
  renderCart();
}

function removeFromCart(menuId) {
  state.cart = state.cart.filter((line) => line.menuId !== menuId);
  renderCart();
}

function submitOrder() {
  if (!state.cart.length) {
    alert("请先选择至少一道菜");
    return;
  }

  const user = document.getElementById("order-user").value.trim() || "家人";
  const table = document.getElementById("order-table").value.trim() || "家里";
  const note = document.getElementById("order-note").value.trim();

  const items = state.cart
    .map((line) => {
      const menu = state.menu.find((it) => it.id === line.menuId);
      if (!menu) return null;
      return {
        menuId: menu.id,
        name: menu.name,
        price: menu.price,
        qty: line.qty,
        subtotal: menu.price * line.qty
      };
    })
    .filter(Boolean);

  const total = items.reduce((sum, item) => sum + item.subtotal, 0);

  state.orders.unshift({
    id: `o${Date.now()}`,
    user,
    table,
    note,
    items,
    total,
    status: "pending",
    createdAt: Date.now()
  });

  state.cart = [];
  saveData();
  renderCart();

  document.getElementById("order-note").value = "";
  alert("订单已提交，厨师已收到");
}

function renderChef() {
  const panel = document.getElementById("chef");
  panel.innerHTML = document.getElementById("chef-template").innerHTML;

  panel.querySelector("#refresh-chef").addEventListener("click", renderChef);
  panel.querySelector("#logout-chef").addEventListener("click", () => logoutRole("chef"));

  const stats = panel.querySelector("#chef-stats");
  const pending = state.orders.filter((o) => o.status === "pending").length;
  const cooking = state.orders.filter((o) => o.status === "cooking").length;
  const done = state.orders.filter((o) => o.status === "done").length;

  stats.innerHTML = `
    <span class="stat-chip">待接单：${pending}</span>
    <span class="stat-chip">制作中：${cooking}</span>
    <span class="stat-chip">已完成：${done}</span>
  `;

  const list = panel.querySelector("#chef-order-list");
  const sorted = [...state.orders].sort(byStatus);

  if (!sorted.length) {
    list.innerHTML = '<div class="empty">暂无订单</div>';
    return;
  }

  list.innerHTML = sorted
    .map(
      (order) => `
      <div class="order-row">
        <div class="order-head">
          <strong>#${order.id}</strong>
          <span class="status-badge status-${order.status}">${statusText(order.status)}</span>
        </div>
        <div class="order-meta">
          下单人：${order.user} ｜ 位置：${order.table}<br />
          时间：${new Date(order.createdAt).toLocaleString("zh-CN", { hour12: false })} ｜ 合计：${yuan(order.total)}
        </div>
        <div class="order-meta">菜品：${order.items.map((i) => `${i.name}x${i.qty}`).join("、")}</div>
        <div class="order-meta">备注：${order.note || "无"}</div>
        <div class="order-actions">
          ${renderChefActions(order)}
        </div>
      </div>
      `
    )
    .join("");

  list.querySelectorAll("[data-order-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const orderId = btn.dataset.orderId;
      const nextStatus = btn.dataset.orderAction;
      updateOrderStatus(orderId, nextStatus);
    });
  });
}

function renderChefActions(order) {
  if (order.status === "pending") {
    return `<button class="btn success" data-order-id="${order.id}" data-order-action="cooking">开始制作</button>`;
  }
  if (order.status === "cooking") {
    return `<button class="btn primary" data-order-id="${order.id}" data-order-action="done">标记完成</button>`;
  }
  return `<button class="btn ghost" data-order-id="${order.id}" data-order-action="pending">重开订单</button>`;
}

function statusText(status) {
  const map = { pending: "待接单", cooking: "制作中", done: "已完成" };
  return map[status] || status;
}

function updateOrderStatus(orderId, nextStatus) {
  const target = state.orders.find((order) => order.id === orderId);
  if (!target) return;
  target.status = nextStatus;
  saveData();
  renderChef();
}

function renderAdmin() {
  const panel = document.getElementById("admin");
  panel.innerHTML = document.getElementById("admin-template").innerHTML;

  const form = panel.querySelector("#menu-form");
  const resetBtn = panel.querySelector("#menu-reset");
  const logoutBtn = panel.querySelector("#logout-admin");

  form.addEventListener("submit", onSaveMenu);
  resetBtn.addEventListener("click", () => fillMenuForm(null));
  logoutBtn.addEventListener("click", () => logoutRole("admin"));

  renderAdminMenuList();
}

function renderAdminMenuList() {
  const list = document.getElementById("admin-menu-list");
  if (!list) return;

  if (!state.menu.length) {
    list.innerHTML = '<div class="empty">暂无菜单，请先新增</div>';
    return;
  }

  list.innerHTML = state.menu
    .map(
      (item) => `
      <div class="item-row">
        <div class="item-head">
          <strong>${item.name}</strong>
          <span>${yuan(item.price)}</span>
        </div>
        <div class="item-meta">${item.category} · ${item.desc || "无简介"}</div>
        <div class="item-meta">状态：${item.available ? "上架" : "下架"}</div>
        <div class="item-actions">
          <button class="btn ghost" data-edit-id="${item.id}">编辑</button>
          <button class="btn ${item.available ? "danger" : "success"}" data-toggle-id="${item.id}">
            ${item.available ? "下架" : "上架"}
          </button>
          <button class="btn danger" data-delete-id="${item.id}">删除</button>
        </div>
      </div>
      `
    )
    .join("");

  list.querySelectorAll("[data-edit-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = state.menu.find((item) => item.id === btn.dataset.editId);
      fillMenuForm(target || null);
    });
  });

  list.querySelectorAll("[data-toggle-id]").forEach((btn) => {
    btn.addEventListener("click", () => toggleMenu(btn.dataset.toggleId));
  });

  list.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", () => deleteMenu(btn.dataset.deleteId));
  });
}

function fillMenuForm(item) {
  const title = document.getElementById("admin-form-title");
  document.getElementById("menu-id").value = item?.id || "";
  document.getElementById("menu-name").value = item?.name || "";
  document.getElementById("menu-category").value = item?.category || "";
  document.getElementById("menu-price").value = item?.price || "";
  document.getElementById("menu-available").value = String(item?.available ?? true);
  document.getElementById("menu-desc").value = item?.desc || "";
  title.textContent = item ? "编辑菜单" : "新增菜单";
}

function onSaveMenu(event) {
  event.preventDefault();

  const id = document.getElementById("menu-id").value;
  const name = document.getElementById("menu-name").value.trim();
  const category = document.getElementById("menu-category").value.trim();
  const price = Number(document.getElementById("menu-price").value);
  const available = document.getElementById("menu-available").value === "true";
  const desc = document.getElementById("menu-desc").value.trim();

  if (!name || !category || !price || price <= 0) {
    alert("请完整填写菜单信息");
    return;
  }

  if (id) {
    const target = state.menu.find((item) => item.id === id);
    if (!target) return;
    target.name = name;
    target.category = category;
    target.price = price;
    target.available = available;
    target.desc = desc;
  } else {
    state.menu.push({
      id: `m${Date.now()}`,
      name,
      category,
      price,
      available,
      desc
    });
  }

  saveData();
  fillMenuForm(null);
  renderAdminMenuList();

  if (state.activeTab === "family") {
    renderFamily();
  }
}

function toggleMenu(id) {
  const target = state.menu.find((item) => item.id === id);
  if (!target) return;
  target.available = !target.available;
  saveData();
  renderAdminMenuList();
}

function deleteMenu(id) {
  const target = state.menu.find((item) => item.id === id);
  if (!target) return;

  const hasPendingOrder = state.orders.some(
    (order) => order.status !== "done" && order.items.some((item) => item.menuId === id)
  );

  if (hasPendingOrder) {
    alert("该菜品仍在未完成订单中，暂时不能删除");
    return;
  }

  if (!confirm(`确认删除菜品“${target.name}”？`)) {
    return;
  }

  state.menu = state.menu.filter((item) => item.id !== id);
  saveData();
  renderAdminMenuList();
}

init();
