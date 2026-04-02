(function () {
  const STORAGE_KEYS = {
    admin: "incident-admin-auth-v1"
  };

  const state = {
    incidents: [],
    updatedAt: 0,
    syncing: false,
    pollTimer: null,
    editId: "",
    filters: {
      search: "",
      severity: "all",
      status: "all"
    },
    admin: {
      loggedIn: false,
      pin: "9999"
    }
  };

  const statusText = {
    open: "处理中",
    mitigated: "已缓解",
    closed: "已关闭"
  };

  const actionStatusText = {
    todo: "待整改",
    done: "已完成"
  };

  loadAdminState();

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function setSyncStatus(text, isError) {
    const el = document.getElementById("sync-status");
    if (!el) return;
    el.textContent = text;
    el.style.background = isError ? "#f8dede" : "#fbe8d8";
    el.style.color = isError ? "#922" : "#8a4a2b";
  }

  function setLastSync(ts) {
    const el = document.getElementById("last-sync");
    if (!el) return;
    if (!ts) {
      el.textContent = "最后同步：--";
      return;
    }
    el.textContent = `最后同步：${new Date(ts).toLocaleString("zh-CN", { hour12: false })}`;
  }

  function loadAdminState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.admin);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        state.admin.loggedIn = Boolean(parsed.loggedIn);
        if (typeof parsed.pin === "string" && parsed.pin.trim()) {
          state.admin.pin = parsed.pin.trim();
        }
      }
    } catch {
      state.admin.loggedIn = false;
    }
  }

  function saveAdminState() {
    localStorage.setItem(
      STORAGE_KEYS.admin,
      JSON.stringify({
        loggedIn: state.admin.loggedIn,
        pin: state.admin.pin
      })
    );
  }

  function toggleAdminUi() {
    const adminState = document.getElementById("admin-state");
    const loginBtn = document.getElementById("admin-login-btn");
    const logoutBtn = document.getElementById("admin-logout-btn");
    const adminSections = document.querySelectorAll(".admin-only");

    if (adminState) {
      adminState.textContent = state.admin.loggedIn ? "管理员：已登录" : "管理员：未登录";
    }

    if (loginBtn) {
      loginBtn.classList.toggle("hidden", state.admin.loggedIn);
    }

    if (logoutBtn) {
      logoutBtn.classList.toggle("hidden", !state.admin.loggedIn);
    }

    adminSections.forEach((node) => {
      node.classList.toggle("hidden", !state.admin.loggedIn);
    });
  }

  function loginAdmin() {
    const pin = prompt("请输入管理员口令", "");
    if (pin === null) return;

    if (pin.trim() !== state.admin.pin) {
      alert("口令错误");
      return;
    }

    state.admin.loggedIn = true;
    saveAdminState();
    toggleAdminUi();
    renderList();
  }

  function logoutAdmin() {
    state.admin.loggedIn = false;
    saveAdminState();
    resetForm();
    toggleAdminUi();
    renderList();
  }

  function normalizeIncident(raw, fallbackId) {
    if (!raw || typeof raw !== "object") return null;
    const title = String(raw.title || "").trim();
    if (!title) return null;

    const tags = Array.isArray(raw.tags)
      ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
      : String(raw.tags || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);

    const actions = Array.isArray(raw.actions)
      ? raw.actions
          .map((action, index) => {
            if (!action || typeof action !== "object") return null;
            const actionTitle = String(action.title || "").trim();
            if (!actionTitle) return null;
            return {
              id: String(action.id || `t${fallbackId}${index}`),
              title: actionTitle,
              owner: String(action.owner || "未分配").trim() || "未分配",
              status: String(action.status || "todo").toLowerCase() === "done" ? "done" : "todo",
              closedAt: String(action.closedAt || "").trim()
            };
          })
          .filter(Boolean)
      : [];

    return {
      id: String(raw.id || fallbackId),
      title,
      system: String(raw.system || "未分类系统").trim() || "未分类系统",
      incidentType: String(raw.incidentType || "未分类").trim() || "未分类",
      severity: String(raw.severity || "P2").toUpperCase(),
      status: String(raw.status || "open").toLowerCase(),
      owner: String(raw.owner || "未分配").trim() || "未分配",
      occurredAt: String(raw.occurredAt || "").trim(),
      durationMin: Math.max(0, Number(raw.durationMin) || 0),
      summary: String(raw.summary || "").trim(),
      tags,
      actions
    };
  }

  function parseIncidentTime(raw) {
    const text = String(raw || "").trim();
    if (!text) return null;

    const normalized = text.replace(/[年./]/g, "-").replace(/月/g, "-").replace(/日/g, "").replace(/\s+/g, " ");
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }

    const match = normalized.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const fallback = new Date(year, month - 1, day);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }

  async function fetchIncidents(force) {
    if (state.syncing) return;
    state.syncing = true;
    setSyncStatus("实时同步中...", false);

    try {
      const response = await fetch("/api/incidents", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();
      if (!Array.isArray(payload.incidents)) {
        throw new Error("invalid payload");
      }

      const serverUpdatedAt = Number(payload.updatedAt) || Date.now();
      if (!force && serverUpdatedAt <= state.updatedAt) {
        setSyncStatus("已连接：自动刷新中", false);
        setLastSync(state.updatedAt);
        return;
      }

      state.updatedAt = serverUpdatedAt;
      state.incidents = payload.incidents
        .map((item, index) => normalizeIncident(item, `q${Date.now()}${index}`))
        .filter(Boolean)
        .sort((a, b) => {
          const severityWeight = { P0: 4, P1: 3, P2: 2, P3: 1 };
          const aScore = severityWeight[a.severity] || 0;
          const bScore = severityWeight[b.severity] || 0;
          if (a.status !== b.status) {
            const statusWeight = { open: 3, mitigated: 2, closed: 1 };
            return (statusWeight[b.status] || 0) - (statusWeight[a.status] || 0);
          }
          return bScore - aScore;
        });

      renderStats();
      renderInsights();
      renderList();
      setSyncStatus("已连接：自动刷新中", false);
      setLastSync(state.updatedAt);
    } catch (error) {
      console.error(error);
      setSyncStatus("连接失败：请先启动服务", true);
    } finally {
      state.syncing = false;
    }
  }

  async function requestJson(url, options) {
    const response = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || `HTTP ${response.status}`);
    }

    return response.json().catch(() => ({}));
  }

  async function saveIncident(event) {
    event.preventDefault();

    if (!state.admin.loggedIn) {
      alert("请先登录管理员再操作");
      return;
    }

    const payload = {
      title: document.getElementById("title-input").value.trim(),
      system: document.getElementById("system-input").value.trim(),
      severity: document.getElementById("severity-input").value,
      status: document.getElementById("status-input").value,
      owner: document.getElementById("owner-input").value.trim(),
      occurredAt: document.getElementById("occurred-at-input").value.trim(),
      durationMin: Number(document.getElementById("duration-input").value) || 0,
      summary: document.getElementById("summary-input").value.trim(),
      incidentType: "质量事故",
      tags: document
        .getElementById("tags-input")
        .value.split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    };

    if (!payload.title || !payload.system || !payload.summary) {
      alert("请至少填写标题、系统、摘要");
      return;
    }

    try {
      const editId = state.editId;
      if (editId) {
        await requestJson(`/api/incidents/${encodeURIComponent(editId)}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
      } else {
        await requestJson("/api/incidents", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }

      resetForm();
      await fetchIncidents(true);
    } catch (error) {
      console.error(error);
      alert("保存失败，请检查服务是否可用");
    }
  }

  async function deleteIncident(id) {
    if (!state.admin.loggedIn) {
      alert("请先登录管理员再操作");
      return;
    }
    if (!confirm("确认删除该事故记录吗？")) return;

    try {
      await requestJson(`/api/incidents/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (state.editId === id) {
        resetForm();
      }
      await fetchIncidents(true);
    } catch (error) {
      console.error(error);
      alert("删除失败，请稍后重试");
    }
  }

  async function quickUpdateStatus(id, status) {
    if (!state.admin.loggedIn) {
      alert("请先登录管理员再操作");
      return;
    }

    try {
      await requestJson(`/api/incidents/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ status })
      });
      await fetchIncidents(true);
    } catch (error) {
      console.error(error);
      alert("状态更新失败");
    }
  }

  function fillForm(incident) {
    state.editId = incident.id;
    document.getElementById("incident-id").value = incident.id;
    document.getElementById("title-input").value = incident.title;
    document.getElementById("system-input").value = incident.system;
    document.getElementById("severity-input").value = incident.severity;
    document.getElementById("status-input").value = incident.status;
    document.getElementById("owner-input").value = incident.owner;
    document.getElementById("occurred-at-input").value = incident.occurredAt;
    document.getElementById("duration-input").value = incident.durationMin;
    document.getElementById("summary-input").value = incident.summary;
    document.getElementById("tags-input").value = incident.tags.join(",");
    document.getElementById("form-title").textContent = "编辑事故";
    document.getElementById("cancel-edit-btn").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    state.editId = "";
    document.getElementById("incident-form").reset();
    document.getElementById("duration-input").value = 0;
    document.getElementById("severity-input").value = "P1";
    document.getElementById("status-input").value = "open";
    document.getElementById("form-title").textContent = "新增事故";
    document.getElementById("cancel-edit-btn").classList.add("hidden");
  }

  function getFilteredIncidents() {
    const q = state.filters.search.trim().toLowerCase();
    return state.incidents.filter((item) => {
      if (state.filters.severity !== "all" && item.severity !== state.filters.severity) {
        return false;
      }
      if (state.filters.status !== "all" && item.status !== state.filters.status) {
        return false;
      }
      if (!q) return true;

      const text = [item.title, item.system, item.summary, item.tags.join(" "), item.incidentType].join(" ").toLowerCase();
      return text.includes(q);
    });
  }

  function buildInsightsModel() {
    const bySeverity = { P0: 0, P1: 0, P2: 0, P3: 0 };
    const bySystem = new Map();
    const byType = new Map();
    const yearMap = new Map();
    const monthMap = new Map();

    const actionStats = {
      total: 0,
      done: 0,
      todo: 0
    };

    let latestYear = null;

    state.incidents.forEach((item) => {
      if (bySeverity[item.severity] !== undefined) {
        bySeverity[item.severity] += 1;
      }
      bySystem.set(item.system, (bySystem.get(item.system) || 0) + 1);
      byType.set(item.incidentType || "未分类", (byType.get(item.incidentType || "未分类") || 0) + 1);

      const when = parseIncidentTime(item.occurredAt);
      if (when) {
        const year = when.getFullYear();
        const month = when.getMonth() + 1;
        latestYear = latestYear === null ? year : Math.max(latestYear, year);
        yearMap.set(year, (yearMap.get(year) || 0) + 1);
        const ym = `${year}-${String(month).padStart(2, "0")}`;
        monthMap.set(ym, (monthMap.get(ym) || 0) + 1);
      }

      const actions = Array.isArray(item.actions) ? item.actions : [];
      actions.forEach((action) => {
        actionStats.total += 1;
        if (action.status === "done") {
          actionStats.done += 1;
        } else {
          actionStats.todo += 1;
        }
      });
    });

    return {
      bySeverity,
      bySystem,
      byType,
      yearMap,
      monthMap,
      latestYear,
      actionStats
    };
  }

  function renderStats() {
    const total = state.incidents.length;
    const open = state.incidents.filter((item) => item.status === "open").length;
    const p0p1 = state.incidents.filter((item) => item.severity === "P0" || item.severity === "P1").length;
    const closed = state.incidents.filter((item) => item.status === "closed").length;

    document.getElementById("stats").innerHTML = `
      <div class="stat"><h3>事故总量</h3><strong>${total}</strong></div>
      <div class="stat"><h3>处理中</h3><strong>${open}</strong></div>
      <div class="stat"><h3>高优先级（P0/P1）</h3><strong>${p0p1}</strong></div>
      <div class="stat"><h3>已关闭</h3><strong>${closed}</strong></div>
    `;
  }

  function renderMiniBars(rows, max, unit) {
    if (!rows.length) {
      return '<div class="empty">暂无数据</div>';
    }

    return rows
      .map(
        (row) => `
          <div class="bar-row">
            <div class="bar-head"><span>${escapeHtml(row.label)}</span><span>${row.value}${unit || ""}</span></div>
            <div class="bar"><span style="width:${Math.round((row.value / max) * 100)}%"></span></div>
          </div>
        `
      )
      .join("");
  }

  function buildDonutStyle(entries) {
    const palette = ["#c84d2f", "#e88a3e", "#2f8f69", "#596ec8", "#9b6acc", "#b46d17"];
    let cursor = 0;
    const total = entries.reduce((sum, item) => sum + item.value, 0) || 1;
    const segments = entries
      .map((item, index) => {
        const ratio = (item.value / total) * 100;
        const start = cursor;
        const end = Math.min(100, cursor + ratio);
        cursor = end;
        return `${palette[index % palette.length]} ${start}% ${end}%`;
      })
      .join(",");

    return { gradient: `conic-gradient(${segments})`, palette };
  }

  function renderDonut(entries) {
    if (!entries.length) {
      return '<div class="empty">暂无数据</div>';
    }

    const { gradient, palette } = buildDonutStyle(entries);
    const total = entries.reduce((sum, item) => sum + item.value, 0) || 1;

    const legend = entries
      .map(
        (item, index) => `
          <li>
            <span class="dot" style="background:${palette[index % palette.length]}"></span>
            <span>${escapeHtml(item.label)}</span>
            <strong>${item.value}（${Math.round((item.value / total) * 100)}%）</strong>
          </li>
        `
      )
      .join("");

    return `
      <div class="donut-wrap">
        <div class="donut" style="background:${gradient}"></div>
        <ul class="donut-legend">${legend}</ul>
      </div>
    `;
  }

  function renderInsights() {
    const model = buildInsightsModel();

    const yearRows = [...model.yearMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([year, value]) => ({ label: `${year}`, value }));
    const yearMax = Math.max(1, ...yearRows.map((item) => item.value));

    const monthRows = [];
    if (model.latestYear !== null) {
      for (let month = 1; month <= 12; month += 1) {
        const key = `${model.latestYear}-${String(month).padStart(2, "0")}`;
        monthRows.push({
          label: `${month}月`,
          value: model.monthMap.get(key) || 0
        });
      }
    }
    const monthMax = Math.max(1, ...monthRows.map((item) => item.value));

    const typeRows = [...model.byType.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    const actionRows = [
      { label: "已完成", value: model.actionStats.done },
      { label: "待整改", value: model.actionStats.todo }
    ];

    const actionRate = model.actionStats.total
      ? Math.round((model.actionStats.done / model.actionStats.total) * 100)
      : 0;

    const container = document.getElementById("insights");
    if (!container) return;

    container.innerHTML = `
      <div class="section-head">
        <h2>事故透视看板</h2>
        <div class="meta">图标化展示：趋势、占比、整改进度</div>
      </div>
      <div class="insight-grid four-cols">
        <article class="insight-card">
          <h3><span class="icon">📅</span> 年度趋势</h3>
          ${renderMiniBars(yearRows, yearMax)}
        </article>
        <article class="insight-card">
          <h3><span class="icon">📈</span> 月度趋势（${model.latestYear || "--"}）</h3>
          ${renderMiniBars(monthRows, monthMax)}
        </article>
        <article class="insight-card">
          <h3><span class="icon">🧩</span> 事故类型占比</h3>
          ${renderDonut(typeRows)}
        </article>
        <article class="insight-card">
          <h3><span class="icon">🛠</span> 整改分布</h3>
          <p class="meta">整改完成率：<strong>${actionRate}%</strong></p>
          ${renderDonut(actionRows)}
        </article>
      </div>
    `;
  }

  function buildActionSummary(actions) {
    if (!actions.length) {
      return { total: 0, done: 0, todo: 0, percent: 0 };
    }

    const done = actions.filter((item) => item.status === "done").length;
    const todo = actions.length - done;
    const percent = Math.round((done / actions.length) * 100);
    return {
      total: actions.length,
      done,
      todo,
      percent
    };
  }

  function renderActionDetails(item) {
    const actions = Array.isArray(item.actions) ? item.actions : [];
    if (!actions.length) {
      return '<div class="action-empty">暂无整改任务</div>';
    }

    const summary = buildActionSummary(actions);
    const rows = actions
      .map(
        (action) => `
          <div class="action-row">
            <span class="action-title">${escapeHtml(action.title)}</span>
            <span class="action-owner">${escapeHtml(action.owner)}</span>
            <span class="action-badge ${action.status === "done" ? "done" : "todo"}">${escapeHtml(actionStatusText[action.status] || "待整改")}</span>
          </div>
        `
      )
      .join("");

    return `
      <div class="action-summary">
        <div>整改项：${summary.total}</div>
        <div>已完成：${summary.done}</div>
        <div>待整改：${summary.todo}</div>
        <div>完成率：${summary.percent}%</div>
      </div>
      <div class="progress"><span style="width:${summary.percent}%"></span></div>
      <div class="action-list">${rows}</div>
    `;
  }

  function renderList() {
    const list = document.getElementById("incident-list");
    const rows = getFilteredIncidents();
    document.getElementById("result-count").textContent = `${rows.length} 条`;

    if (!rows.length) {
      list.innerHTML = '<div class="empty">没有匹配的事故记录</div>';
      return;
    }

    list.innerHTML = rows
      .map((item) => {
        const actionSummary = buildActionSummary(item.actions || []);
        return `
          <article class="incident-card">
            <div class="incident-top">
              <div class="incident-title">${escapeHtml(item.title)}</div>
              <div class="incident-meta">
                <span class="badge s-${escapeHtml(item.severity)}">${escapeHtml(item.severity)}</span>
                <span class="badge st-${escapeHtml(item.status)}">${escapeHtml(statusText[item.status] || item.status)}</span>
              </div>
            </div>
            <div class="incident-meta">
              <span>系统：${escapeHtml(item.system)}</span>
              <span>类型：${escapeHtml(item.incidentType || "未分类")}</span>
              <span>负责人：${escapeHtml(item.owner)}</span>
              <span>发生时间：${escapeHtml(item.occurredAt || "--")}</span>
              <span>持续：${escapeHtml(String(item.durationMin))} 分钟</span>
            </div>
            <p class="incident-summary">${escapeHtml(item.summary || "")}</p>
            <div class="tag-list">${item.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>
            <div class="action-kpis">
              <span>整改项 ${actionSummary.total}</span>
              <span>完成 ${actionSummary.done}</span>
              <span>待整改 ${actionSummary.todo}</span>
              <span>完成率 ${actionSummary.percent}%</span>
            </div>
            <details class="incident-detail">
              <summary>查看整改清单</summary>
              ${renderActionDetails(item)}
            </details>
            <div class="incident-actions">
              <select data-status-id="${escapeHtml(item.id)}" ${state.admin.loggedIn ? "" : "disabled"}>
                <option value="open" ${item.status === "open" ? "selected" : ""}>处理中</option>
                <option value="mitigated" ${item.status === "mitigated" ? "selected" : ""}>已缓解</option>
                <option value="closed" ${item.status === "closed" ? "selected" : ""}>已关闭</option>
              </select>
              ${
                state.admin.loggedIn
                  ? `<button class="btn ghost small" data-edit-id="${escapeHtml(item.id)}">编辑</button>
                     <button class="btn danger small" data-delete-id="${escapeHtml(item.id)}">删除</button>`
                  : ""
              }
            </div>
          </article>
        `;
      })
      .join("");

    list.querySelectorAll("[data-edit-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const incident = state.incidents.find((i) => i.id === btn.dataset.editId);
        if (incident) fillForm(incident);
      });
    });

    list.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", () => deleteIncident(btn.dataset.deleteId));
    });

    list.querySelectorAll("[data-status-id]").forEach((select) => {
      select.addEventListener("change", () => quickUpdateStatus(select.dataset.statusId, select.value));
    });
  }

  function bindEvents() {
    document.getElementById("incident-form").addEventListener("submit", saveIncident);
    document.getElementById("cancel-edit-btn").addEventListener("click", resetForm);
    document.getElementById("refresh-btn").addEventListener("click", () => fetchIncidents(true));
    document.getElementById("admin-login-btn").addEventListener("click", loginAdmin);
    document.getElementById("admin-logout-btn").addEventListener("click", logoutAdmin);

    document.getElementById("search-input").addEventListener("input", (event) => {
      state.filters.search = event.target.value;
      renderList();
    });

    document.getElementById("severity-filter").addEventListener("change", (event) => {
      state.filters.severity = event.target.value;
      renderList();
    });

    document.getElementById("status-filter").addEventListener("change", (event) => {
      state.filters.status = event.target.value;
      renderList();
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        fetchIncidents(true);
      }
    });
  }

  function init() {
    toggleAdminUi();
    bindEvents();
    fetchIncidents(true);
    state.pollTimer = setInterval(() => {
      fetchIncidents(false);
    }, 2000);
  }

  init();
})();
