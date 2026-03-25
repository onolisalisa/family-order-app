import { firebaseConfig } from "./firebase-config.js";
import { publicApiConfig } from "./public-api-config.js";

const STORAGE_KEYS = {
  menu: "family-order-menu-v3",
  orders: "family-order-orders-v3",
  fridge: "family-order-fridge-v1",
  auth: "family-order-auth-v3",
  cloudConfig: "family-order-cloud-config-v1",
  publicApiConfig: "family-order-public-api-config-v1"
};

const COMMON_MENU_LIBRARY = [
  {
    id: "m1",
    name: "白切鸡",
    category: "热菜",
    price: 58,
    desc: "皮爽肉嫩，蘸姜葱汁",
    available: true,
    ingredients: [
      { name: "三黄鸡", qty: 1, unit: "只" },
      { name: "姜", qty: 30, unit: "克" },
      { name: "小葱", qty: 40, unit: "克" }
    ]
  },
  {
    id: "m2",
    name: "清蒸鲈鱼",
    category: "热菜",
    price: 68,
    desc: "鲜嫩少油",
    available: true,
    ingredients: [
      { name: "鲈鱼", qty: 1, unit: "条" },
      { name: "姜丝", qty: 20, unit: "克" },
      { name: "蒸鱼豉油", qty: 25, unit: "毫升" }
    ]
  },
  {
    id: "m3",
    name: "豉汁蒸排骨",
    category: "热菜",
    price: 42,
    desc: "豉香浓郁，嫩滑下饭",
    available: true,
    ingredients: [
      { name: "排骨", qty: 450, unit: "克" },
      { name: "豆豉", qty: 25, unit: "克" },
      { name: "蒜末", qty: 20, unit: "克" }
    ]
  },
  {
    id: "m4",
    name: "叉烧",
    category: "热菜",
    price: 46,
    desc: "广式蜜汁，焦香软嫩",
    available: true,
    ingredients: [
      { name: "梅头肉", qty: 500, unit: "克" },
      { name: "叉烧酱", qty: 45, unit: "克" },
      { name: "蜂蜜", qty: 20, unit: "克" }
    ]
  },
  {
    id: "m5",
    name: "咕噜肉",
    category: "热菜",
    price: 40,
    desc: "酸甜开胃，孩子爱吃",
    available: true,
    ingredients: [
      { name: "里脊肉", qty: 400, unit: "克" },
      { name: "菠萝", qty: 150, unit: "克" },
      { name: "彩椒", qty: 1, unit: "个" }
    ]
  },
  {
    id: "m6",
    name: "蒜蓉菜心",
    category: "素菜",
    price: 18,
    desc: "脆嫩清甜",
    available: true,
    ingredients: [
      { name: "菜心", qty: 450, unit: "克" },
      { name: "蒜末", qty: 20, unit: "克" }
    ]
  },
  {
    id: "m7",
    name: "上汤娃娃菜",
    category: "素菜",
    price: 22,
    desc: "清甜鲜香",
    available: true,
    ingredients: [
      { name: "娃娃菜", qty: 2, unit: "颗" },
      { name: "皮蛋", qty: 1, unit: "个" },
      { name: "咸蛋", qty: 1, unit: "个" }
    ]
  },
  {
    id: "m8",
    name: "广东腊味煲仔饭",
    category: "热菜",
    price: 32,
    desc: "锅巴焦香",
    available: true,
    ingredients: [
      { name: "丝苗米", qty: 180, unit: "克" },
      { name: "广式腊肠", qty: 1, unit: "根" },
      { name: "广式腊肉", qty: 80, unit: "克" }
    ]
  },
  {
    id: "m9",
    name: "老火玉米胡萝卜排骨汤",
    category: "汤类",
    price: 30,
    desc: "家常老火靓汤",
    available: true,
    ingredients: [
      { name: "排骨", qty: 400, unit: "克" },
      { name: "玉米", qty: 1, unit: "根" },
      { name: "胡萝卜", qty: 1, unit: "根" }
    ]
  },
  {
    id: "m10",
    name: "紫菜蛋花汤",
    category: "汤类",
    price: 16,
    desc: "暖胃清淡",
    available: true,
    ingredients: [
      { name: "紫菜", qty: 1, unit: "包" },
      { name: "鸡蛋", qty: 1, unit: "个" }
    ]
  },
  {
    id: "m11",
    name: "冻柠茶",
    category: "饮品",
    price: 10,
    desc: "广式茶餐厅风味",
    available: true,
    ingredients: [
      { name: "红茶", qty: 1, unit: "包" },
      { name: "柠檬", qty: 1, unit: "个" },
      { name: "冰块", qty: 8, unit: "块" }
    ]
  },
  {
    id: "m12",
    name: "可乐",
    category: "饮品",
    price: 8,
    desc: "冰镇",
    available: true,
    ingredients: [{ name: "可乐", qty: 1, unit: "听" }]
  }
];

const defaultMenu = COMMON_MENU_LIBRARY;

const defaultFridge = [
  { id: "f1", name: "五花肉", qty: 300, unit: "克", note: "冷冻层" },
  { id: "f2", name: "鸡蛋", qty: 8, unit: "个", note: "冷藏层" },
  { id: "f3", name: "番茄", qty: 3, unit: "个", note: "蔬菜盒" },
  { id: "f4", name: "可乐", qty: 6, unit: "听", note: "饮料区" }
];

const DEFAULT_RECIPE_MAP = new Map(
  defaultMenu.flatMap((item) => [
    [item.id, item.ingredients.map((ingredient) => ({ ...ingredient }))],
    [item.name, item.ingredients.map((ingredient) => ({ ...ingredient }))]
  ])
);

const state = {
  activeTab: "family",
  menu: normalizeMenu(loadData(STORAGE_KEYS.menu, defaultMenu)),
  orders: normalizeOrders(loadData(STORAGE_KEYS.orders, [])),
  fridge: normalizeFridge(loadData(STORAGE_KEYS.fridge, defaultFridge)),
  cart: [],
  auth: loadData(STORAGE_KEYS.auth, {
    chefLoggedIn: false,
    adminLoggedIn: false,
    pins: {
      chef: "1688",
      admin: "9999"
    }
  }),
  cloud: {
    mode: "local",
    ready: false,
    connecting: false,
    docRef: null,
    setDoc: null,
    onSnapshotUnsub: null,
    serverTimestamp: null,
    config: loadData(STORAGE_KEYS.cloudConfig, null)
  },
  lan: {
    ready: false,
    syncing: false,
    updatedAt: 0,
    pollTimer: null
  },
  publicApi: {
    ready: false,
    syncing: false,
    updatedAt: 0,
    pollTimer: null,
    config: loadData(STORAGE_KEYS.publicApiConfig, null)
  }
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

function normalizeIngredient(raw, fallbackUnit = "份") {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const name = String(raw.name || "").trim();
  const qty = Number(raw.qty);
  const unit = String(raw.unit || fallbackUnit).trim() || fallbackUnit;

  if (!name || !Number.isFinite(qty) || qty <= 0) {
    return null;
  }

  return { name, qty, unit };
}

function cloneRecipeFor(item) {
  const defaultRecipe = DEFAULT_RECIPE_MAP.get(item.id) || DEFAULT_RECIPE_MAP.get(item.name);
  return defaultRecipe ? defaultRecipe.map((ingredient) => ({ ...ingredient })) : [];
}

function normalizeMenuItem(item, index) {
  const normalized = {
    id: String(item?.id || `m${Date.now()}${index}`),
    name: String(item?.name || "未命名菜品").trim(),
    category: String(item?.category || "未分类").trim(),
    price: Math.max(1, Number(item?.price) || 1),
    desc: String(item?.desc || "").trim(),
    available: Boolean(item?.available)
  };

  const ingredients = Array.isArray(item?.ingredients)
    ? item.ingredients.map((ingredient) => normalizeIngredient(ingredient)).filter(Boolean)
    : [];
  normalized.ingredients = ingredients.length ? ingredients : cloneRecipeFor(normalized);
  return normalized;
}

function isPlaceholderText(value) {
  const text = String(value || "").trim();
  if (!text) return true;
  if (text.replace(/\?/g, "").trim() === "") return true;
  return false;
}

function isValidMenuItem(item) {
  if (!item || typeof item !== "object") return false;
  if (isPlaceholderText(item.name)) return false;
  if (isPlaceholderText(item.category)) return false;
  return true;
}

function normalizeMenu(menu) {
  if (!Array.isArray(menu)) {
    return defaultMenu.map((item, index) => normalizeMenuItem(item, index));
  }

  const normalized = menu.map((item, index) => normalizeMenuItem(item, index)).filter((item) => isValidMenuItem(item));
  if (!normalized.length) {
    return defaultMenu.map((item, index) => normalizeMenuItem(item, index));
  }
  return normalized;
}

function mergeCommonMenuTemplates(menu) {
  const byName = new Map(menu.map((item) => [item.name, item]));
  let changed = false;

  COMMON_MENU_LIBRARY.forEach((template, index) => {
    const existing = byName.get(template.name);
    if (!existing) {
      menu.push(normalizeMenuItem(template, menu.length + index));
      changed = true;
      return;
    }

    if (!Array.isArray(existing.ingredients) || existing.ingredients.length === 0) {
      existing.ingredients = template.ingredients.map((ingredient) => ({ ...ingredient }));
      changed = true;
    }
  });

  return changed;
}

function normalizeOrder(order, index) {
  const items = Array.isArray(order?.items)
    ? order.items
        .map((item) => {
          const name = String(item?.name || "").trim();
          const qty = Math.max(1, Number(item?.qty) || 1);
          const price = Math.max(0, Number(item?.price) || 0);
          return {
            menuId: String(item?.menuId || ""),
            name,
            price,
            qty,
            subtotal: Math.max(0, Number(item?.subtotal) || price * qty)
          };
        })
        .filter((item) => item.name && !isPlaceholderText(item.name))
    : [];

  return {
    id: String(order?.id || `o${Date.now()}${index}`),
    user: String(order?.user || "家人").trim() || "家人",
    table: String(order?.table || "家里").trim() || "家里",
    note: String(order?.note || "").trim(),
    items,
    total: Math.max(0, Number(order?.total) || items.reduce((sum, item) => sum + item.subtotal, 0)),
    status: order?.status === "done" ? "done" : "pending",
    createdAt: Number(order?.createdAt) || Date.now()
  };
}

function normalizeOrders(orders) {
  if (!Array.isArray(orders)) {
    return [];
  }
  return orders.map((order, index) => normalizeOrder(order, index)).filter((order) => order.items.length > 0);
}

function normalizeFridgeItem(item, index) {
  const name = String(item?.name || "").trim();
  const unit = String(item?.unit || "份").trim() || "份";
  const qty = Math.max(0, Number(item?.qty) || 0);

  return {
    id: String(item?.id || `f${Date.now()}${index}`),
    name,
    unit,
    qty,
    note: String(item?.note || "").trim()
  };
}

function normalizeFridge(fridge) {
  if (!Array.isArray(fridge)) {
    return defaultFridge.map((item, index) => normalizeFridgeItem(item, index));
  }
  return fridge
    .map((item, index) => normalizeFridgeItem(item, index))
    .filter((item) => item.name && !isPlaceholderText(item.name) && !isPlaceholderText(item.unit));
}

function saveLocal() {
  localStorage.setItem(STORAGE_KEYS.menu, JSON.stringify(normalizeMenu(state.menu)));
  localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(normalizeOrders(state.orders)));
  localStorage.setItem(STORAGE_KEYS.fridge, JSON.stringify(normalizeFridge(state.fridge)));
  localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(state.auth));
}

function getEffectiveCloudConfig() {
  if (state.cloud.config && typeof state.cloud.config === "object") {
    return state.cloud.config;
  }
  return firebaseConfig;
}

function saveCloudConfig(config) {
  state.cloud.config = config;
  localStorage.setItem(STORAGE_KEYS.cloudConfig, JSON.stringify(config));
}

function getEffectivePublicApiConfig() {
  if (state.publicApi.config && typeof state.publicApi.config === "object") {
    return state.publicApi.config;
  }
  return publicApiConfig;
}

function savePublicApiConfig(config) {
  state.publicApi.config = config;
  localStorage.setItem(STORAGE_KEYS.publicApiConfig, JSON.stringify(config));
}

function isCloudConfigReady(config) {
  if (!config) return false;
  const required = [config.apiKey, config.authDomain, config.projectId, config.appId];
  return required.every((value) => typeof value === "string" && value.trim().length > 0);
}

function setSyncStatus(text) {
  const el = document.getElementById("sync-status");
  if (!el) return;
  el.textContent = text;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}

function normalizeBaseUrl(baseUrl) {
  return (baseUrl || "").trim().replace(/\/+$/, "");
}

function resolvePublicApiBaseUrl(config = getEffectivePublicApiConfig()) {
  const fromConfig = normalizeBaseUrl(config?.baseUrl || "");
  if (fromConfig) {
    return fromConfig;
  }
  if (location.protocol.startsWith("http")) {
    return normalizeBaseUrl(location.origin);
  }
  return "";
}

function buildPublicApiHeaders() {
  const config = getEffectivePublicApiConfig();
  const headers = { "Content-Type": "application/json" };
  if (config?.token) {
    headers.Authorization = `Bearer ${config.token}`;
  }
  return headers;
}

function bindSyncStatusAction() {
  const el = document.getElementById("sync-status");
  if (!el) return;
  el.addEventListener("click", async () => {
    if (state.cloud.ready || state.cloud.connecting || state.publicApi.ready || state.lan.ready) {
      return;
    }
    const mode = prompt(
      "请选择配置方式：\n1 = Firebase\n2 = 公网API（推荐，适合任意网络）\n取消 = 暂不配置"
    );
    if (!mode) return;

    if (mode.trim() === "1") {
      const raw = prompt(
        "请粘贴 Firebase 配置对象（从 firebaseConfig = { ... } 到 }）。\n示例：{\"apiKey\":\"...\",\"authDomain\":\"...\",\"projectId\":\"...\",\"appId\":\"...\"}"
      );
      if (!raw) return;

      const parsed = parseFirebaseConfigInput(raw);
      if (!parsed) {
        alert("配置解析失败，请复制完整内容后重试。");
        return;
      }

      saveCloudConfig(parsed);
      await initCloud();
      return;
    }

    if (mode.trim() === "2") {
      const baseUrl = prompt("请输入公网 API 地址，例如：https://your-app.onrender.com");
      if (!baseUrl) return;
      const token = prompt("如果你配置了 APP_TOKEN，请输入（未配置可留空）", "") || "";
      savePublicApiConfig({
        baseUrl: normalizeBaseUrl(baseUrl),
        token: token.trim()
      });
      await initCloud();
      return;
    }

    alert("未识别的选项，请输入 1 或 2。");
  });
}

function parseFirebaseConfigInput(raw) {
  const normalized = raw.replace(/const\s+firebaseConfig\s*=\s*/g, "").replace(/;\s*$/g, "").trim();

  try {
    return JSON.parse(normalized);
  } catch {
    try {
      const obj = new Function(`return (${normalized});`)();
      if (obj && typeof obj === "object") {
        return obj;
      }
    } catch {
      return null;
    }
  }
  return null;
}

async function persistData() {
  state.menu = normalizeMenu(state.menu);
  state.orders = normalizeOrders(state.orders);
  state.fridge = normalizeFridge(state.fridge);
  saveLocal();

  if (state.publicApi.ready) {
    await pushPublicApiState();
    return;
  }

  if (state.cloud.mode !== "cloud" || !state.cloud.ready || !state.cloud.docRef) {
    if (state.lan.ready) {
      await pushLanState();
    }
    return;
  }

  try {
    await state.cloud.setDoc(
      state.cloud.docRef,
      {
        menu: state.menu,
        orders: state.orders,
        fridge: state.fridge,
        updatedAt: state.cloud.serverTimestamp()
      },
      { merge: true }
    );
  } catch (error) {
    console.error(error);
    setSyncStatus("数据模式：云端异常，已回退本地");
  }
}

async function detectPublicApi(config) {
  const base = resolvePublicApiBaseUrl(config);
  if (!base) {
    return false;
  }

  try {
    const healthResponse = await fetch(`${base}/api/health`, { cache: "no-store" });
    if (!healthResponse.ok) {
      return false;
    }

    const apiResponse = await fetch(`${base}/api`, { cache: "no-store" });
    if (!apiResponse.ok) {
      return false;
    }

    const payload = await apiResponse.json();
    return payload?.service === "family-order-public-api";
  } catch {
    return false;
  }
}

async function pullPublicApiState() {
  if (!state.publicApi.ready || state.publicApi.syncing) return;

  const config = getEffectivePublicApiConfig();
  const base = resolvePublicApiBaseUrl(config);
  if (!base) {
    return;
  }
  state.publicApi.syncing = true;

  try {
    const response = await fetch(`${base}/api/state`, {
      cache: "no-store",
      headers: buildPublicApiHeaders()
    });
    if (!response.ok) return;

    const data = await response.json();
    if (!Array.isArray(data.menu) || !Array.isArray(data.orders)) return;
    if (typeof data.updatedAt === "number" && data.updatedAt <= state.publicApi.updatedAt) {
      return;
    }

    state.menu = normalizeMenu(data.menu);
    mergeCommonMenuTemplates(state.menu);
    state.orders = normalizeOrders(data.orders);
    state.fridge = normalizeFridge(data.fridge || []);
    state.publicApi.updatedAt = typeof data.updatedAt === "number" ? data.updatedAt : Date.now();
    saveLocal();
    renderActiveTab();
  } catch (error) {
    console.error(error);
  } finally {
    state.publicApi.syncing = false;
  }
}

async function pushPublicApiState() {
  if (!state.publicApi.ready) return;

  const config = getEffectivePublicApiConfig();
  const base = resolvePublicApiBaseUrl(config);
  if (!base) {
    return;
  }

  try {
    const response = await fetch(`${base}/api/state`, {
      method: "PUT",
      headers: buildPublicApiHeaders(),
      body: JSON.stringify({
        menu: state.menu,
        orders: state.orders,
        fridge: state.fridge
      })
    });

    if (!response.ok) return;
    const data = await response.json();
    if (typeof data.updatedAt === "number") {
      state.publicApi.updatedAt = data.updatedAt;
    }
  } catch (error) {
    console.error(error);
  }
}

async function initPublicApi() {
  const config = getEffectivePublicApiConfig();
  const hasPublicApi = await detectPublicApi(config);
  if (!hasPublicApi) {
    state.publicApi.ready = false;
    return false;
  }

  state.publicApi.ready = true;
  setSyncStatus("数据模式：公网实时同步");
  await pullPublicApiState();

  if (state.publicApi.pollTimer) {
    clearInterval(state.publicApi.pollTimer);
  }
  state.publicApi.pollTimer = setInterval(() => {
    pullPublicApiState();
  }, 2000);

  return true;
}

async function detectLanApi() {
  if (!location.protocol.startsWith("http")) {
    return false;
  }

  try {
    const response = await fetch("/api/health", { cache: "no-store" });
    return response.ok;
  } catch {
    return false;
  }
}

async function pullLanState() {
  if (!state.lan.ready || state.lan.syncing) return;

  state.lan.syncing = true;
  try {
    const response = await fetch("/api/state", { cache: "no-store" });
    if (!response.ok) return;

    const data = await response.json();
    if (!Array.isArray(data.menu) || !Array.isArray(data.orders)) return;
    if (typeof data.updatedAt === "number" && data.updatedAt <= state.lan.updatedAt) {
      return;
    }

    state.menu = normalizeMenu(data.menu);
    mergeCommonMenuTemplates(state.menu);
    state.orders = normalizeOrders(data.orders);
    state.fridge = normalizeFridge(data.fridge || []);
    state.lan.updatedAt = typeof data.updatedAt === "number" ? data.updatedAt : Date.now();
    saveLocal();
    renderActiveTab();
  } catch (error) {
    console.error(error);
  } finally {
    state.lan.syncing = false;
  }
}

async function pushLanState() {
  if (!state.lan.ready) return;

  try {
    const response = await fetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        menu: state.menu,
        orders: state.orders,
        fridge: state.fridge
      })
    });

    if (!response.ok) return;
    const data = await response.json();
    if (typeof data.updatedAt === "number") {
      state.lan.updatedAt = data.updatedAt;
    }
  } catch (error) {
    console.error(error);
  }
}

async function initLan() {
  const hasLanApi = await detectLanApi();
  if (!hasLanApi) {
    state.lan.ready = false;
    return;
  }

  state.lan.ready = true;
  setSyncStatus("数据模式：局域网实时同步");
  await pullLanState();

  if (state.lan.pollTimer) {
    clearInterval(state.lan.pollTimer);
  }
  state.lan.pollTimer = setInterval(() => {
    pullLanState();
  }, 2000);
}

function trimNumber(value) {
  const number = Number(value) || 0;
  if (Number.isInteger(number)) {
    return String(number);
  }
  return number.toFixed(1).replace(/\.0$/, "");
}

function formatQty(value, unit = "") {
  return `${trimNumber(value)}${unit}`;
}

function yuan(value) {
  return `¥${Number(value).toFixed(0)}`;
}

function byStatus(a, b) {
  const score = { pending: 1, done: 2 };
  return score[a.status] - score[b.status] || b.createdAt - a.createdAt;
}

function getAvailableMenu() {
  return state.menu.filter((item) => item.available);
}

function getActiveOrders() {
  return state.orders.filter((order) => order.status !== "done");
}

function buildIngredientKey(name, unit) {
  return `${String(name).trim().toLowerCase()}::${String(unit).trim()}`;
}

function buildDishDemand() {
  const dishMap = new Map();

  getActiveOrders().forEach((order) => {
    order.items.forEach((item) => {
      const key = item.menuId || item.name;
      const existing = dishMap.get(key) || { name: item.name, qty: 0 };
      existing.qty += item.qty;
      dishMap.set(key, existing);
    });
  });

  return [...dishMap.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name, "zh-CN"));
}

function buildPrepSummary() {
  const menuById = new Map(state.menu.map((item) => [item.id, item]));
  const stockMap = new Map();
  const requiredMap = new Map();
  const missingRecipes = new Set();

  state.fridge.forEach((item) => {
    const key = buildIngredientKey(item.name, item.unit);
    const existing = stockMap.get(key) || { name: item.name, unit: item.unit, qty: 0 };
    existing.qty += item.qty;
    stockMap.set(key, existing);
  });

  getActiveOrders().forEach((order) => {
    order.items.forEach((orderedItem) => {
      const menuItem = menuById.get(orderedItem.menuId) || state.menu.find((item) => item.name === orderedItem.name);
      const ingredients = Array.isArray(menuItem?.ingredients) ? menuItem.ingredients : [];

      if (!ingredients.length) {
        missingRecipes.add(orderedItem.name);
        return;
      }

      ingredients.forEach((ingredient) => {
        const key = buildIngredientKey(ingredient.name, ingredient.unit);
        const existing = requiredMap.get(key) || {
          name: ingredient.name,
          unit: ingredient.unit,
          qty: 0,
          dishes: new Set()
        };

        existing.qty += ingredient.qty * orderedItem.qty;
        existing.dishes.add(orderedItem.name);
        requiredMap.set(key, existing);
      });
    });
  });

  const rows = [...requiredMap.values()]
    .map((item) => {
      const stock = stockMap.get(buildIngredientKey(item.name, item.unit))?.qty || 0;
      const shortage = Math.max(item.qty - stock, 0);
      return {
        name: item.name,
        unit: item.unit,
        requiredQty: item.qty,
        stockQty: stock,
        shortageQty: shortage,
        dishes: [...item.dishes].sort((a, b) => a.localeCompare(b, "zh-CN"))
      };
    })
    .sort((a, b) => b.shortageQty - a.shortageQty || b.requiredQty - a.requiredQty || a.name.localeCompare(b.name, "zh-CN"));

  return {
    rows,
    missingRecipes: [...missingRecipes].sort((a, b) => a.localeCompare(b, "zh-CN"))
  };
}

function buildOrderIngredientSummary(order) {
  const menuById = new Map(state.menu.map((item) => [item.id, item]));
  const requiredMap = new Map();

  order.items.forEach((orderedItem) => {
    const menuItem = menuById.get(orderedItem.menuId) || state.menu.find((item) => item.name === orderedItem.name);
    const ingredients = Array.isArray(menuItem?.ingredients) ? menuItem.ingredients : [];

    ingredients.forEach((ingredient) => {
      const key = buildIngredientKey(ingredient.name, ingredient.unit);
      const existing = requiredMap.get(key) || { name: ingredient.name, unit: ingredient.unit, requiredQty: 0 };
      existing.requiredQty += ingredient.qty * orderedItem.qty;
      requiredMap.set(key, existing);
    });
  });

  return [...requiredMap.values()].map((item) => {
    const availableQty = state.fridge
      .filter((stock) => buildIngredientKey(stock.name, stock.unit) === buildIngredientKey(item.name, item.unit))
      .reduce((sum, stock) => sum + stock.qty, 0);
    return {
      ...item,
      availableQty,
      shortageQty: Math.max(item.requiredQty - availableQty, 0)
    };
  });
}

function consumeFridgeIngredients(requirements) {
  requirements.forEach((item) => {
    let remaining = item.requiredQty;
    const candidates = state.fridge
      .filter((stock) => buildIngredientKey(stock.name, stock.unit) === buildIngredientKey(item.name, item.unit))
      .sort((a, b) => b.qty - a.qty);

    candidates.forEach((stock) => {
      if (remaining <= 0) return;
      const used = Math.min(stock.qty, remaining);
      stock.qty = Math.max(0, Number((stock.qty - used).toFixed(3)));
      remaining -= used;
    });
  });

  state.fridge = state.fridge.filter((item) => item.qty > 0);
}

async function procureShortage(name, unit, qty) {
  const amount = Number(qty);
  if (!Number.isFinite(amount) || amount <= 0) {
    return;
  }

  const target = state.fridge.find((item) => buildIngredientKey(item.name, item.unit) === buildIngredientKey(name, unit));
  if (target) {
    target.qty += amount;
    target.note = target.note || "采购补货";
  } else {
    state.fridge.push({
      id: `f${Date.now()}`,
      name,
      unit,
      qty: amount,
      note: "采购补货"
    });
  }

  await persistData();
  renderAdminProcurement();
  renderFridgeList();
  if (state.activeTab === "chef") {
    renderChef();
  }
}

function renderSummaryList(container, rows, renderer, emptyText) {
  if (!container) return;
  if (!rows.length) {
    container.innerHTML = `<div class="empty">${escapeHtml(emptyText)}</div>`;
    return;
  }
  container.innerHTML = rows.map(renderer).join("");
}

function renderMissingRecipes(container, names) {
  if (!container) return;
  if (!names.length) {
    container.innerHTML = "";
    return;
  }

  container.innerHTML = `
    <div class="notice-card">
      以下菜品还没有配置备料组成，系统暂时无法准确算出采购量：${names.map((name) => escapeHtml(name)).join("、")}
    </div>
  `;
}

function ingredientLinesToText(ingredients) {
  return ingredients.map((ingredient) => `${ingredient.name} ${trimNumber(ingredient.qty)} ${ingredient.unit}`).join("\n");
}

function parseIngredientsInput(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!lines.length) {
    return { ok: false, message: "请至少填写一条备料组成" };
  }

  const ingredients = [];
  for (const line of lines) {
    const match = line.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*([^\d\s].*)?$/);
    if (!match) {
      return { ok: false, message: `这行无法识别：${line}。请按“食材 数量 单位”填写` };
    }

    const ingredient = normalizeIngredient({
      name: match[1].trim(),
      qty: Number(match[2]),
      unit: (match[3] || "份").trim()
    });

    if (!ingredient) {
      return { ok: false, message: `这行填写不完整：${line}` };
    }

    ingredients.push(ingredient);
  }

  return { ok: true, ingredients };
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
      <p class="item-meta">请输入${roleName}口令后进入。</p>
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

  saveLocal();
  renderActiveTab();
}

function logoutRole(role) {
  if (role === "chef") {
    state.auth.chefLoggedIn = false;
  } else {
    state.auth.adminLoggedIn = false;
  }
  saveLocal();
  renderActiveTab();
}

function renderFamily() {
  const panel = document.getElementById("family");
  panel.innerHTML = document.getElementById("family-template").innerHTML;

  const categoryFilter = panel.querySelector("#family-category-filter");
  const categories = ["全部", ...new Set(getAvailableMenu().map((item) => item.category))];
  categoryFilter.innerHTML = categories.map((cat) => `<option value="${escapeAttr(cat)}">${escapeHtml(cat)}</option>`).join("");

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
          <strong>${escapeHtml(item.name)}</strong>
          <span>${yuan(item.price)}</span>
        </div>
        <div class="item-meta">${escapeHtml(item.category)} · ${escapeHtml(item.desc || "无简介")}</div>
        <div class="item-actions">
          <button class="btn primary" data-add-id="${escapeAttr(item.id)}">加入订单</button>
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

  list.innerHTML = state.cart
    .map((line) => {
      const menu = state.menu.find((item) => item.id === line.menuId);
      if (!menu) return "";
      return `
      <div class="item-row">
        <div class="item-head">
          <strong>${escapeHtml(menu.name)}</strong>
          <span>${yuan(menu.price * line.qty)}</span>
        </div>
        <div class="item-actions">
          <button class="btn ghost" data-minus-id="${escapeAttr(line.menuId)}">-</button>
          <span>数量 ${line.qty}</span>
          <button class="btn ghost" data-plus-id="${escapeAttr(line.menuId)}">+</button>
          <button class="btn danger" data-remove-id="${escapeAttr(line.menuId)}">移除</button>
        </div>
      </div>
      `;
    })
    .join("");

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

async function submitOrder() {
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
  await persistData();
  renderCart();

  document.getElementById("order-note").value = "";
  alert("订单已提交，系统已更新备料清单");
}

function renderChef() {
  const panel = document.getElementById("chef");
  panel.innerHTML = document.getElementById("chef-template").innerHTML;

  panel.querySelector("#refresh-chef").addEventListener("click", renderChef);
  panel.querySelector("#logout-chef").addEventListener("click", () => logoutRole("chef"));

  const activeOrders = getActiveOrders();
  const dishDemand = buildDishDemand();
  const prepSummary = buildPrepSummary();
  const stats = panel.querySelector("#chef-stats");
  const dishes = dishDemand.reduce((sum, item) => sum + item.qty, 0);
  const shortages = prepSummary.rows.filter((row) => row.shortageQty > 0).length;
  const processed = state.orders.filter((order) => order.status === "done").length;

  stats.innerHTML = `
    <span class="stat-chip">待处理订单：${activeOrders.length}</span>
    <span class="stat-chip">待备菜单份数：${dishes}</span>
    <span class="stat-chip">需采购食材：${shortages}</span>
    <span class="stat-chip">已处理订单：${processed}</span>
  `;

  renderSummaryList(
    panel.querySelector("#chef-dish-summary"),
    dishDemand,
    (item) => `
      <div class="item-row summary-row">
        <div class="summary-main">
          <strong>${escapeHtml(item.name)}</strong>
          <span class="item-meta">来自未处理订单</span>
        </div>
        <div class="summary-side">${item.qty} 份</div>
      </div>
    `,
    "当前没有待备料菜品"
  );

  renderSummaryList(
    panel.querySelector("#chef-fridge-summary"),
    [...state.fridge].sort((a, b) => a.name.localeCompare(b.name, "zh-CN")),
    (item) => `
      <div class="item-row summary-row">
        <div class="summary-main">
          <strong>${escapeHtml(item.name)}</strong>
          <span class="item-meta">${escapeHtml(item.note || "未填写备注")}</span>
        </div>
        <div class="summary-side">${formatQty(item.qty, item.unit)}</div>
      </div>
    `,
    "冰箱库存还是空的，请先去管理员页录入"
  );

  renderMissingRecipes(panel.querySelector("#chef-missing-recipes"), prepSummary.missingRecipes);

  renderSummaryList(
    panel.querySelector("#chef-prep-list"),
    prepSummary.rows,
    (item) => `
      <div class="item-row">
        <div class="item-head">
          <strong>${escapeHtml(item.name)}</strong>
          <span class="status-badge ${item.shortageQty > 0 ? "status-shortage" : "status-ready"}">
            ${item.shortageQty > 0 ? `还差 ${formatQty(item.shortageQty, item.unit)}` : "库存足够"}
          </span>
        </div>
        <div class="item-meta">需备：${formatQty(item.requiredQty, item.unit)} ｜ 冰箱：${formatQty(item.stockQty, item.unit)}</div>
        <div class="item-meta">涉及菜品：${item.dishes.map((dish) => escapeHtml(dish)).join("、")}</div>
      </div>
    `,
    "当前没有待备料订单"
  );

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
          <strong>#${escapeHtml(order.id)}</strong>
          <span class="status-badge status-${order.status}">${statusText(order.status)}</span>
        </div>
        <div class="order-meta">
          下单人：${escapeHtml(order.user)} ｜ 位置：${escapeHtml(order.table)}<br />
          时间：${new Date(order.createdAt).toLocaleString("zh-CN", { hour12: false })} ｜ 合计：${yuan(order.total)}
        </div>
        <div class="order-meta">菜品：${order.items.map((item) => `${escapeHtml(item.name)}x${item.qty}`).join("、")}</div>
        <div class="order-meta">备注：${escapeHtml(order.note || "无")}</div>
        <div class="order-actions">${renderChefActions(order)}</div>
      </div>
      `
    )
    .join("");

  list.querySelectorAll("[data-order-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await updateOrderStatus(btn.dataset.orderId, btn.dataset.orderAction);
    });
  });
}

function renderChefActions(order) {
  if (order.status === "pending") {
    return `
      <button class="btn success" data-order-id="${escapeAttr(order.id)}" data-order-action="done-consume">处理并扣减库存</button>
      <button class="btn ghost" data-order-id="${escapeAttr(order.id)}" data-order-action="done">仅标记已处理</button>
    `;
  }
  return `<button class="btn ghost" data-order-id="${escapeAttr(order.id)}" data-order-action="pending">重新纳入备料</button>`;
}

function statusText(status) {
  const map = { pending: "待备料", done: "已处理" };
  return map[status] || status;
}

async function updateOrderStatus(orderId, nextStatus) {
  const target = state.orders.find((order) => order.id === orderId);
  if (!target) return;

  if (nextStatus === "done-consume") {
    const requirements = buildOrderIngredientSummary(target);
    const shortages = requirements.filter((item) => item.shortageQty > 0);

    if (shortages.length) {
      alert(
        `库存不足，无法自动扣减。请先采购：${shortages
          .map((item) => `${item.name}${formatQty(item.shortageQty, item.unit)}`)
          .join("、")}`
      );
      return;
    }

    consumeFridgeIngredients(requirements);
    target.status = "done";
    await persistData();
    renderChef();
    return;
  }

  target.status = nextStatus;
  await persistData();
  renderChef();
}

function renderAdmin() {
  const panel = document.getElementById("admin");
  panel.innerHTML = document.getElementById("admin-template").innerHTML;

  panel.querySelector("#menu-form").addEventListener("submit", onSaveMenu);
  panel.querySelector("#menu-reset").addEventListener("click", () => fillMenuForm(null));
  panel.querySelector("#logout-admin").addEventListener("click", () => logoutRole("admin"));
  panel.querySelector("#fridge-form").addEventListener("submit", onSaveFridge);
  panel.querySelector("#fridge-reset").addEventListener("click", () => fillFridgeForm(null));

  renderAdminMenuList();
  renderFridgeList();
  renderAdminProcurement();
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
          <strong>${escapeHtml(item.name)}</strong>
          <span>${yuan(item.price)}</span>
        </div>
        <div class="item-meta">${escapeHtml(item.category)} · ${escapeHtml(item.desc || "无简介")}</div>
        <div class="item-meta">备料：${escapeHtml(item.ingredients.length ? ingredientLinesToText(item.ingredients).replace(/\n/g, "、") : "未配置")}</div>
        <div class="item-meta">状态：${item.available ? "上架" : "下架"}</div>
        <div class="item-actions">
          <button class="btn ghost" data-edit-id="${escapeAttr(item.id)}">编辑</button>
          <button class="btn ${item.available ? "danger" : "success"}" data-toggle-id="${escapeAttr(item.id)}">
            ${item.available ? "下架" : "上架"}
          </button>
          <button class="btn danger" data-delete-id="${escapeAttr(item.id)}">删除</button>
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
    btn.addEventListener("click", async () => toggleMenu(btn.dataset.toggleId));
  });

  list.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", async () => deleteMenu(btn.dataset.deleteId));
  });
}

function fillMenuForm(item) {
  document.getElementById("admin-form-title").textContent = item ? "编辑菜单" : "新增菜单";
  document.getElementById("menu-id").value = item?.id || "";
  document.getElementById("menu-name").value = item?.name || "";
  document.getElementById("menu-category").value = item?.category || "";
  document.getElementById("menu-price").value = item?.price || "";
  document.getElementById("menu-available").value = String(item?.available ?? true);
  document.getElementById("menu-desc").value = item?.desc || "";
  document.getElementById("menu-ingredients").value = item ? ingredientLinesToText(item.ingredients || []) : "";
}

async function onSaveMenu(event) {
  event.preventDefault();

  const id = document.getElementById("menu-id").value;
  const name = document.getElementById("menu-name").value.trim();
  const category = document.getElementById("menu-category").value.trim();
  const price = Number(document.getElementById("menu-price").value);
  const available = document.getElementById("menu-available").value === "true";
  const desc = document.getElementById("menu-desc").value.trim();
  const parsedIngredients = parseIngredientsInput(document.getElementById("menu-ingredients").value);

  if (!name || !category || !price || price <= 0) {
    alert("请完整填写菜单信息");
    return;
  }

  if (!parsedIngredients.ok) {
    alert(parsedIngredients.message);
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
    target.ingredients = parsedIngredients.ingredients;
  } else {
    state.menu.push({
      id: `m${Date.now()}`,
      name,
      category,
      price,
      available,
      desc,
      ingredients: parsedIngredients.ingredients
    });
  }

  await persistData();
  fillMenuForm(null);
  renderAdminMenuList();
  renderAdminProcurement();
  if (state.activeTab === "family") {
    renderFamily();
  }
}

async function toggleMenu(id) {
  const target = state.menu.find((item) => item.id === id);
  if (!target) return;
  target.available = !target.available;
  await persistData();
  renderAdminMenuList();
}

async function deleteMenu(id) {
  const target = state.menu.find((item) => item.id === id);
  if (!target) return;

  const hasPendingOrder = state.orders.some(
    (order) => order.status !== "done" && order.items.some((item) => item.menuId === id)
  );
  if (hasPendingOrder) {
    alert("该菜品仍在未处理订单中，暂时不能删除");
    return;
  }

  if (!confirm(`确认删除菜品“${target.name}”？`)) {
    return;
  }

  state.menu = state.menu.filter((item) => item.id !== id);
  await persistData();
  renderAdminMenuList();
  renderAdminProcurement();
}

function fillFridgeForm(item) {
  document.getElementById("fridge-form-title").textContent = item ? "编辑冰箱库存" : "新增冰箱库存";
  document.getElementById("fridge-id").value = item?.id || "";
  document.getElementById("fridge-name").value = item?.name || "";
  document.getElementById("fridge-unit").value = item?.unit || "";
  document.getElementById("fridge-qty").value = item?.qty ?? "";
  document.getElementById("fridge-note").value = item?.note || "";
}

function renderFridgeList() {
  const list = document.getElementById("fridge-list");
  if (!list) return;

  const sorted = [...state.fridge].sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  renderSummaryList(
    list,
    sorted,
    (item) => `
      <div class="item-row">
        <div class="item-head">
          <strong>${escapeHtml(item.name)}</strong>
          <span>${formatQty(item.qty, item.unit)}</span>
        </div>
        <div class="item-meta">${escapeHtml(item.note || "未填写备注")}</div>
        <div class="item-actions">
          <button class="btn ghost" data-fridge-edit-id="${escapeAttr(item.id)}">编辑</button>
          <button class="btn danger" data-fridge-delete-id="${escapeAttr(item.id)}">删除</button>
        </div>
      </div>
    `,
    "冰箱库存还是空的"
  );

  list.querySelectorAll("[data-fridge-edit-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = state.fridge.find((item) => item.id === btn.dataset.fridgeEditId);
      fillFridgeForm(target || null);
    });
  });

  list.querySelectorAll("[data-fridge-delete-id]").forEach((btn) => {
    btn.addEventListener("click", async () => deleteFridgeItem(btn.dataset.fridgeDeleteId));
  });
}

async function onSaveFridge(event) {
  event.preventDefault();

  const id = document.getElementById("fridge-id").value;
  const name = document.getElementById("fridge-name").value.trim();
  const unit = document.getElementById("fridge-unit").value.trim();
  const qty = Number(document.getElementById("fridge-qty").value);
  const note = document.getElementById("fridge-note").value.trim();

  if (!name || !unit || !Number.isFinite(qty) || qty < 0) {
    alert("请完整填写冰箱库存信息");
    return;
  }

  if (id) {
    const target = state.fridge.find((item) => item.id === id);
    if (!target) return;
    target.name = name;
    target.unit = unit;
    target.qty = qty;
    target.note = note;
  } else {
    state.fridge.push({ id: `f${Date.now()}`, name, unit, qty, note });
  }

  await persistData();
  fillFridgeForm(null);
  renderFridgeList();
  renderAdminProcurement();
  if (state.activeTab === "chef") {
    renderChef();
  }
}

async function deleteFridgeItem(id) {
  const target = state.fridge.find((item) => item.id === id);
  if (!target) return;

  if (!confirm(`确认删除库存“${target.name}”吗？`)) {
    return;
  }

  state.fridge = state.fridge.filter((item) => item.id !== id);
  await persistData();
  renderFridgeList();
  renderAdminProcurement();
  if (state.activeTab === "chef") {
    renderChef();
  }
}

function renderAdminProcurement() {
  const prepSummary = buildPrepSummary();
  renderMissingRecipes(document.getElementById("admin-missing-recipes"), prepSummary.missingRecipes);
  renderSummaryList(
    document.getElementById("admin-procurement-list"),
    prepSummary.rows,
    (item) => `
      <div class="item-row">
        <div class="item-head">
          <strong>${escapeHtml(item.name)}</strong>
          <span class="status-badge ${item.shortageQty > 0 ? "status-shortage" : "status-ready"}">
            ${item.shortageQty > 0 ? `建议补货 ${formatQty(item.shortageQty, item.unit)}` : "无需补货"}
          </span>
        </div>
        <div class="item-meta">订单需求：${formatQty(item.requiredQty, item.unit)} ｜ 冰箱现有：${formatQty(item.stockQty, item.unit)}</div>
        <div class="item-meta">涉及菜品：${item.dishes.map((dish) => escapeHtml(dish)).join("、")}</div>
        ${
          item.shortageQty > 0
            ? `<div class="item-actions"><button class="btn primary" data-procure-name="${escapeAttr(item.name)}" data-procure-unit="${escapeAttr(item.unit)}" data-procure-qty="${item.shortageQty}">已采购入库（${formatQty(item.shortageQty, item.unit)}）</button></div>`
            : ""
        }
      </div>
    `,
    "当前没有待采购食材"
  );

  const container = document.getElementById("admin-procurement-list");
  container?.querySelectorAll("[data-procure-name]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await procureShortage(btn.dataset.procureName, btn.dataset.procureUnit, btn.dataset.procureQty);
    });
  });
}

async function initCloud() {
  const publicReady = await initPublicApi();
  if (publicReady) {
    return;
  }

  const config = getEffectiveCloudConfig();
  if (!isCloudConfigReady(config)) {
    state.cloud.mode = "local";
    state.cloud.ready = false;
    await initLan();
    if (!state.lan.ready) {
      setSyncStatus("数据模式：本地模式（点这里配置云端）");
    }
    return;
  }

  try {
    state.cloud.connecting = true;
    const firebaseAppMod = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js");
    const firestoreMod = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js");

    const app = firebaseAppMod.initializeApp(config);
    const db = firestoreMod.getFirestore(app);
    const docRef = firestoreMod.doc(db, "family-order", "shared");

    state.cloud.mode = "cloud";
    state.cloud.ready = true;
    state.cloud.docRef = docRef;
    state.cloud.setDoc = firestoreMod.setDoc;
    state.cloud.serverTimestamp = firestoreMod.serverTimestamp;

    if (state.cloud.onSnapshotUnsub) {
      state.cloud.onSnapshotUnsub();
    }

    state.cloud.onSnapshotUnsub = firestoreMod.onSnapshot(docRef, async (snapshot) => {
      if (!snapshot.exists()) {
        await persistData();
        setSyncStatus("数据模式：云端实时同步（首次初始化完成）");
        return;
      }

      const cloudData = snapshot.data() || {};
      if (Array.isArray(cloudData.menu)) {
        state.menu = normalizeMenu(cloudData.menu);
        mergeCommonMenuTemplates(state.menu);
      }
      if (Array.isArray(cloudData.orders)) {
        state.orders = normalizeOrders(cloudData.orders);
      }
      if (Array.isArray(cloudData.fridge)) {
        state.fridge = normalizeFridge(cloudData.fridge);
      }

      saveLocal();
      setSyncStatus("数据模式：云端实时同步");
      renderActiveTab();
    });

    setSyncStatus("数据模式：云端连接中...");
  } catch (error) {
    console.error(error);
    state.cloud.mode = "local";
    state.cloud.ready = false;
    await initLan();
    if (!state.lan.ready) {
      setSyncStatus("数据模式：本地模式（云端连接失败，点这里重试）");
    }
  } finally {
    state.cloud.connecting = false;
  }
}

async function init() {
  if (mergeCommonMenuTemplates(state.menu)) {
    await persistData();
  }

  bindTabs();
  bindSyncStatusAction();
  tickClock();
  setInterval(tickClock, 1000);
  renderActiveTab();
  await initCloud();
}

init();
