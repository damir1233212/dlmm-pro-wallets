const PAGE_SIZE = 50;

const state = {
  data: null,
  filter: "all",
  search: "",
  eoaOnly: false,
  sort: "fees_desc",
  page: 1,
  expandedWallet: null,
  chartTab: "top-earners",
};

function shortAddr(addr) {
  if (!addr || addr.length < 12) return addr || "";
  return `${addr.slice(0, 5)}…${addr.slice(-4)}`;
}

function fmtUsd(val, signed = false) {
  const n = Number(val || 0);
  const abs = Math.abs(n);
  const formatted = abs >= 1000
    ? abs.toLocaleString("en-US", { maximumFractionDigits: 0 })
    : abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (signed) {
    return `${n >= 0 ? "+" : "-"}$${formatted}`;
  }
  return `$${formatted}`;
}

function fmtTime(ts) {
  if (!ts) return "—";
  const d = new Date(ts * 1000);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toISOString().slice(0, 16).replace("T", " ") + "Z";
}

function makeBadge(label, cls) {
  const span = document.createElement("span");
  span.className = `badge ${cls}`;
  span.textContent = label;
  return span;
}

function copyText(text, triggerBtn) {
  if (!navigator.clipboard) return;
  navigator.clipboard.writeText(text).then(() => {
    if (!triggerBtn) return;
    const prev = triggerBtn.textContent;
    triggerBtn.textContent = "Copied";
    setTimeout(() => {
      triggerBtn.textContent = prev;
    }, 1100);
  });
}

function matchesFilter(w) {
  if (state.eoaOnly && w.account_type !== "EOA") return false;
  switch (state.filter) {
    case "lp_any":
      if (!(w.lp_positions > 0 || (w.closed_positions || 0) > 0)) return false;
      break;
    case "lp_closed":
      if (!((w.closed_positions || 0) > 0)) return false;
      break;
    case "creators":
      if (!(w.pools_created > 0)) return false;
      break;
    case "limit_orders":
      if (!(w.limit_orders > 0 || (w.recent_tx_actions || []).some((a) => a.includes("limit_order")))) return false;
      break;
    case "whitelisted":
      if (w.whitelisted !== true) return false;
      break;
    default:
      break;
  }

  const q = state.search.trim().toLowerCase();
  if (!q) return true;
  if (w.wallet.toLowerCase().includes(q)) return true;
  if ((w.account_type || "").toLowerCase().includes(q)) return true;
  if ((w.launchpads || []).some((l) => l.toLowerCase().includes(q))) return true;
  if ((w.sample_created_pools || []).some((p) => (p.name || "").toLowerCase().includes(q) || (p.address || "").toLowerCase().includes(q))) return true;
  if ((w.lp_pool_addresses || []).some((p) => p.toLowerCase().includes(q))) return true;
  return false;
}

function sortWallets(list) {
  const copy = [...list];
  const cmpNum = (a, b, key) => (Number(b[key] || 0) - Number(a[key] || 0)) || a.wallet.localeCompare(b.wallet);
  switch (state.sort) {
    case "pnl_desc":
      return copy.sort((a, b) => cmpNum(a, b, "total_pnl_usd"));
    case "open_lp_desc":
      return copy.sort((a, b) => cmpNum(a, b, "lp_positions"));
    case "closed_lp_desc":
      return copy.sort((a, b) => cmpNum(a, b, "closed_positions"));
    case "pools_created_desc":
      return copy.sort((a, b) => cmpNum(a, b, "pools_created"));
    case "limit_orders_desc":
      return copy.sort((a, b) => cmpNum(a, b, "limit_orders"));
    case "recent_desc":
      return copy.sort((a, b) => cmpNum(a, b, "last_activity_at"));
    case "fees_desc":
    default:
      return copy.sort((a, b) => cmpNum(a, b, "all_time_fees_usd") || cmpNum(a, b, "lp_positions"));
  }
}

function getFilteredSorted() {
  if (!state.data) return [];
  return sortWallets(state.data.wallets.filter(matchesFilter));
}

function renderSummary() {
  const s = state.data?.stats || {};
  document.getElementById("statTotalWallets").textContent = (s.unique_wallets ?? 0).toLocaleString("en-US");
  const lpAny = state.data.wallets.filter((w) => w.lp_positions > 0 || (w.closed_positions || 0) > 0).length;
  document.getElementById("statLpWallets").textContent = lpAny.toLocaleString("en-US");
  document.getElementById("statCreators").textContent = (s.pool_creators ?? 0).toLocaleString("en-US");
  document.getElementById("statClosedPositions").textContent = (s.total_closed_positions ?? 0).toLocaleString("en-US");
  document.getElementById("statTotalFees").textContent = fmtUsd(s.total_all_time_fees_usd ?? 0);
  const wlChecked = (s.whitelisted_true ?? 0) + (s.whitelisted_false ?? 0);
  document.getElementById("statWhitelisted").textContent = `${s.whitelisted_true ?? 0} / ${wlChecked}`;
  document.getElementById("waitlistCount").textContent = s.waitlist_count ? s.waitlist_count.toLocaleString("en-US") : "4,629";
  document.getElementById("updatedAt").textContent = state.data.generated_at_utc ? `Snapshot: ${state.data.generated_at_utc}` : "";
}

function buildDetailRow(w) {
  const tr = document.createElement("tr");
  tr.className = "detail-row";
  const td = document.createElement("td");
  td.colSpan = 12;

  const grid = document.createElement("div");
  grid.className = "detail-grid";

  const finBox = document.createElement("div");
  finBox.className = "detail-box";
  const finTitle = document.createElement("div");
  finTitle.className = "detail-title";
  finTitle.textContent = "LP Activity Summary";
  const finList = document.createElement("div");
  finList.className = "detail-list";
  const lines = [
    `Full address: ${w.wallet}`,
    `All-time deposits: ${fmtUsd(w.all_time_deposits_usd || 0)}`,
    `All-time withdrawals: ${fmtUsd(w.all_time_withdrawals_usd || 0)}`,
    `Current LP balances: ${fmtUsd(w.open_balances_usd || 0)} (unclaimed: ${fmtUsd(w.unclaimed_fees_usd || 0)})`,
    `Closed pools: ${w.closed_pools || 0} · Closed positions: ${w.closed_positions || 0}`,
  ];
  for (const txt of lines) {
    const sp = document.createElement("span");
    sp.textContent = txt;
    finList.appendChild(sp);
  }
  finBox.append(finTitle, finList);
  grid.appendChild(finBox);

  const poolBox = document.createElement("div");
  poolBox.className = "detail-box";
  const poolTitle = document.createElement("div");
  poolTitle.className = "detail-title";
  poolTitle.textContent = "Sample Pools & Launchpads";
  const poolList = document.createElement("div");
  poolList.className = "detail-list";

  if ((w.launchpads || []).length) {
    const lp = document.createElement("span");
    lp.textContent = `Launchpads: ${w.launchpads.join(", ")}`;
    poolList.appendChild(lp);
  }
  for (const p of w.sample_created_pools || []) {
    const a = document.createElement("a");
    a.href = `https://app.meteora.ag/dlmm-pro/${p.address}`;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = `Created: ${p.name} (${shortAddr(p.address)})`;
    poolList.appendChild(a);
  }
  for (const pa of w.lp_pool_addresses || []) {
    const a = document.createElement("a");
    a.href = `https://app.meteora.ag/dlmm-pro/${pa}`;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = `LP Pool: ${shortAddr(pa)}`;
    poolList.appendChild(a);
  }
  if ((w.recent_tx_actions || []).length) {
    const act = document.createElement("span");
    act.textContent = `Recent ix: ${w.recent_tx_actions.join(", ")}`;
    poolList.appendChild(act);
  }
  if (!poolList.childElementCount) {
    const none = document.createElement("span");
    none.textContent = "No sample pools recorded.";
    poolList.appendChild(none);
  }
  poolBox.append(poolTitle, poolList);
  grid.appendChild(poolBox);

  td.appendChild(grid);
  tr.appendChild(td);
  return tr;
}

function renderTable() {
  const tbody = document.getElementById("walletTableBody");
  const filtered = getFilteredSorted();
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;

  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  document.getElementById("resultsCount").textContent =
    `Showing ${pageItems.length ? start + 1 : 0}–${start + pageItems.length} of ${filtered.length} wallets`;

  tbody.replaceChildren();
  if (!pageItems.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 12;
    td.className = "empty-state";
    td.textContent = "No wallets match the active filter.";
    tr.appendChild(td);
    tbody.appendChild(tr);
    renderPagination(0, 1);
    return;
  }

  pageItems.forEach((w, idx) => {
    const tr = document.createElement("tr");
    tr.className = "wallet-row";

    const tdRank = document.createElement("td");
    tdRank.className = "mono";
    tdRank.textContent = String(start + idx + 1);

    const tdWallet = document.createElement("td");
    const cell = document.createElement("div");
    cell.className = "wallet-cell";
    const addrBtn = document.createElement("button");
    addrBtn.type = "button";
    addrBtn.className = "addr-btn";
    addrBtn.title = `Click to copy ${w.wallet}`;
    addrBtn.textContent = shortAddr(w.wallet);
    addrBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      copyText(w.wallet, addrBtn);
    });
    cell.appendChild(addrBtn);
    tdWallet.appendChild(cell);

    const tdRoles = document.createElement("td");
    const badges = document.createElement("div");
    badges.className = "badges";
    if (w.lp_positions > 0) badges.appendChild(makeBadge("Active LP", "badge-lp"));
    if ((w.closed_positions || 0) > 0) badges.appendChild(makeBadge("Closed LP", "badge-closed"));
    if (w.pools_created > 0) badges.appendChild(makeBadge("Creator", "badge-creator"));
    if (w.limit_orders > 0) badges.appendChild(makeBadge("Limit Order", "badge-lo"));
    if (w.account_type && w.account_type.startsWith("PDA/")) {
      const label = w.account_type.includes("FqGg2Y1F") ? "HawkFi PDA" : "PDA";
      badges.appendChild(makeBadge(label, "badge-pda"));
    }
    tdRoles.appendChild(badges);

    const tdWl = document.createElement("td");
    if (w.whitelisted === true) {
      tdWl.className = "wl-yes";
      tdWl.textContent = "Yes";
    } else if (w.whitelisted === false) {
      tdWl.className = "wl-no";
      tdWl.textContent = "No";
    } else {
      tdWl.className = "wl-pending";
      tdWl.textContent = "—";
    }

    const mkNum = (val) => {
      const td = document.createElement("td");
      td.className = "num mono";
      td.textContent = Number(val || 0).toLocaleString("en-US");
      return td;
    };

    const tdFees = document.createElement("td");
    tdFees.className = "num mono " + ((w.all_time_fees_usd || 0) > 0 ? "pos-val" : "");
    tdFees.textContent = fmtUsd(w.all_time_fees_usd || 0);

    const tdPnl = document.createElement("td");
    const pnl = Number(w.total_pnl_usd || 0);
    tdPnl.className = "num mono " + (pnl > 0 ? "pos-val" : pnl < 0 ? "neg-val" : "");
    tdPnl.textContent = pnl === 0 ? "$0.00" : fmtUsd(pnl, true);

    const tdLast = document.createElement("td");
    tdLast.className = "num mono";
    tdLast.textContent = fmtTime(w.last_activity_at);

    const tdLinks = document.createElement("td");
    const lg = document.createElement("div");
    lg.className = "link-group";
    const aSol = document.createElement("a");
    aSol.href = `https://solscan.io/account/${w.wallet}`;
    aSol.target = "_blank";
    aSol.rel = "noopener noreferrer";
    aSol.textContent = "Solscan";
    aSol.addEventListener("click", (e) => e.stopPropagation());
    const aLp = document.createElement("a");
    aLp.href = `https://app.lpagent.io/portfolio?address=${w.wallet}`;
    aLp.target = "_blank";
    aLp.rel = "noopener noreferrer";
    aLp.textContent = "LP Agent";
    aLp.addEventListener("click", (e) => e.stopPropagation());
    lg.append(aSol, aLp);
    tdLinks.appendChild(lg);

    tr.append(
      tdRank,
      tdWallet,
      tdRoles,
      tdWl,
      mkNum(w.lp_positions),
      mkNum(w.closed_positions),
      mkNum(w.limit_orders),
      mkNum(w.pools_created),
      tdFees,
      tdPnl,
      tdLast,
      tdLinks
    );

    tr.dataset.wallet = w.wallet;
    if (state.expandedWallet === w.wallet) {
      tr.classList.add("is-selected");
    }

    tr.addEventListener("click", () => {
      state.expandedWallet = state.expandedWallet === w.wallet ? null : w.wallet;
      renderTable();
    });

    tbody.appendChild(tr);
    if (state.expandedWallet === w.wallet) {
      tbody.appendChild(buildDetailRow(w));
    }
  });

  renderPagination(filtered.length, totalPages);
}

function renderPagination(totalItems, totalPages) {
  const bar = document.getElementById("paginationBar");
  bar.replaceChildren();
  if (totalItems <= PAGE_SIZE) return;

  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "page-btn";
  prev.textContent = "Previous";
  prev.disabled = state.page <= 1;
  prev.addEventListener("click", () => {
    state.page -= 1;
    renderTable();
  });

  const info = document.createElement("span");
  info.className = "mono";
  info.style.fontSize = "12px";
  info.style.color = "var(--text-muted)";
  info.textContent = `Page ${state.page} / ${totalPages}`;

  const next = document.createElement("button");
  next.type = "button";
  next.className = "page-btn";
  next.textContent = "Next";
  next.disabled = state.page >= totalPages;
  next.addEventListener("click", () => {
    state.page += 1;
    renderTable();
  });

  bar.append(prev, info, next);
}

function exportCsv() {
  const rows = getFilteredSorted();
  const headers = [
    "wallet", "account_type", "whitelisted", "on_waitlist",
    "lp_positions", "closed_positions", "closed_pools", "limit_orders",
    "pools_created", "all_time_fees_usd", "total_pnl_usd",
    "all_time_deposits_usd", "last_activity_at"
  ];
  const csvLines = [headers.join(",")];
  for (const r of rows) {
    csvLines.push([
      r.wallet,
      `"${(r.account_type || "").replace(/"/g, '""')}"`,
      r.whitelisted === null ? "" : r.whitelisted,
      r.onWaitlist === null ? "" : r.onWaitlist,
      r.lp_positions || 0,
      r.closed_positions || 0,
      r.closed_pools || 0,
      r.limit_orders || 0,
      r.pools_created || 0,
      r.all_time_fees_usd || 0,
      r.total_pnl_usd || 0,
      r.all_time_deposits_usd || 0,
      r.last_activity_at || 0,
    ].join(","));
  }
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "dlmm_pro_wallets.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function initEvents() {
  const copyProgramBtn = document.getElementById("copyProgramBtn");
  copyProgramBtn.addEventListener("click", () => {
    const hint = copyProgramBtn.querySelector(".copy-hint");
    copyText(copyProgramBtn.dataset.copy, hint);
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.search = e.target.value;
    state.page = 1;
    renderTable();
  });

  document.getElementById("filterPills").addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn) return;
    document.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    state.filter = btn.dataset.filter;
    state.page = 1;
    renderTable();
  });

  document.getElementById("eoaOnlyCheckbox").addEventListener("change", (e) => {
    state.eoaOnly = e.target.checked;
    state.page = 1;
    renderTable();
  });

  document.getElementById("sortSelect").addEventListener("change", (e) => {
    state.sort = e.target.value;
    state.page = 1;
    renderTable();
  });

  document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);

  const chartTabs = document.getElementById("chartTabs");
  if (chartTabs) {
    chartTabs.addEventListener("click", (e) => {
      const btn = e.target.closest(".chart-tab");
      if (!btn) return;
      chartTabs.querySelectorAll(".chart-tab").forEach((t) => {
        t.classList.remove("active");
        t.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      state.chartTab = btn.dataset.chartTab || "top-earners";
      renderAnalytics();
    });
  }
}

function applyCohortFilter(filterName) {
  const pill = document.querySelector(`.pill[data-filter="${filterName}"]`);
  if (!pill) return;
  document.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
  pill.classList.add("active");
  state.filter = filterName;
  state.page = 1;
  renderTable();
  document.querySelector(".toolbar")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function focusWalletInTable(walletAddr) {
  state.filter = "all";
  state.eoaOnly = false;
  state.search = "";
  state.sort = "fees_desc";
  document.querySelectorAll(".pill").forEach((p) => {
    p.classList.toggle("active", p.dataset.filter === "all");
  });
  const eoaCb = document.getElementById("eoaOnlyCheckbox");
  if (eoaCb) eoaCb.checked = false;
  const searchEl = document.getElementById("searchInput");
  if (searchEl) searchEl.value = "";
  const sortEl = document.getElementById("sortSelect");
  if (sortEl) sortEl.value = "fees_desc";

  const filtered = getFilteredSorted();
  const idx = filtered.findIndex((w) => w.wallet === walletAddr);
  if (idx >= 0) {
    state.page = Math.floor(idx / PAGE_SIZE) + 1;
  } else {
    state.page = 1;
  }
  state.expandedWallet = walletAddr;
  renderTable();
  const row = document.querySelector(`tr.wallet-row[data-wallet="${CSS.escape(walletAddr)}"]`);
  if (row) {
    row.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function renderAnalytics() {
  if (!state.data || !window.DlmmCharts) return;
  window.DlmmCharts.render(state.data, state.chartTab, {
    onSelectWallet: focusWalletInTable,
    onApplyFilter: applyCohortFilter,
  });
}

async function boot() {
  initEvents();
  try {
    const res = await fetch("./data/wallets.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
    renderSummary();
    renderAnalytics();
    renderTable();
  } catch (err) {
    const tbody = document.getElementById("walletTableBody");
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 12;
    td.className = "empty-state";
    td.textContent = `Failed to load data/wallets.json (${err.message}).`;
    tr.appendChild(td);
    tbody.replaceChildren(tr);
  }
}

boot();
