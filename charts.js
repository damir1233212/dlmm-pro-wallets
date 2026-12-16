(() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  function elSvg(tag, attrs = {}, text = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    if (text !== null) node.textContent = text;
    return node;
  }

  function fmtCompactUsd(val) {
    const n = Number(val || 0);
    const abs = Math.abs(n);
    if (abs >= 1_000_000) return `${n < 0 ? "-" : ""}$${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${n < 0 ? "-" : ""}$${(abs / 1_000).toFixed(1)}K`;
    return `${n < 0 ? "-" : ""}$${abs.toFixed(0)}`;
  }

  function fmtExactUsd(val, signed = false) {
    const n = Number(val || 0);
    const abs = Math.abs(n);
    const body = abs >= 1000
      ? abs.toLocaleString("en-US", { maximumFractionDigits: 0 })
      : abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (signed) return `${n >= 0 ? "+" : "-"}$${body}`;
    return `$${body}`;
  }

  function shortAddr(addr) {
    if (!addr || addr.length < 11) return addr || "";
    return `${addr.slice(0, 5)}…${addr.slice(-4)}`;
  }

  function positionTooltip(tooltipEl, wrapEl, clientX, clientY) {
    const rect = wrapEl.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    tooltipEl.hidden = false;
    const tw = tooltipEl.offsetWidth || 210;
    const th = tooltipEl.offsetHeight || 84;
    const left = relX + 14 + tw > rect.width ? Math.max(8, relX - tw - 14) : Math.max(8, relX + 14);
    const top = relY - th - 10 < 8 ? Math.min(rect.height - th - 8, relY + 14) : Math.max(8, relY - th - 10);
    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
  }

  function setTooltipRows(tooltipEl, title, rows, hint = "") {
    tooltipEl.replaceChildren();
    const head = document.createElement("div");
    head.className = "chart-tip-title";
    head.textContent = title;
    tooltipEl.appendChild(head);

    for (const [label, value, cls] of rows) {
      const line = document.createElement("div");
      line.className = "chart-tip-row";
      const l = document.createElement("span");
      l.className = "chart-tip-label";
      l.textContent = label;
      const v = document.createElement("span");
      v.className = `chart-tip-val mono ${cls || ""}`;
      v.textContent = value;
      line.append(l, v);
      tooltipEl.appendChild(line);
    }

    if (hint) {
      const foot = document.createElement("div");
      foot.className = "chart-tip-hint";
      foot.textContent = hint;
      tooltipEl.appendChild(foot);
    }
  }

  function renderTopEarnersChart(stageEl, tooltipEl, wallets, onSelectWallet) {
    const top = [...wallets]
      .filter((w) => Number(w.all_time_fees_usd || 0) > 0)
      .sort((a, b) => Number(b.all_time_fees_usd || 0) - Number(a.all_time_fees_usd || 0))
      .slice(0, 15);

    stageEl.replaceChildren();
    if (!top.length) {
      const empty = document.createElement("div");
      empty.className = "chart-empty";
      empty.textContent = "No fee-earning wallets in snapshot.";
      stageEl.appendChild(empty);
      return;
    }

    const totalFees = wallets.reduce((acc, w) => acc + Number(w.all_time_fees_usd || 0), 0);
    const maxFee = Math.max(...top.map((w) => Number(w.all_time_fees_usd || 0)), 1);

    const width = 720;
    const rowH = 25;
    const topPad = 14;
    const bottomPad = 24;
    const leftPad = 172;
    const rightPad = 76;
    const plotW = width - leftPad - rightPad;
    const height = topPad + top.length * rowH + bottomPad;

    const svg = elSvg("svg", {
      viewBox: `0 0 ${width} ${height}`,
      class: "analytics-svg",
      role: "img",
      "aria-label": "Top 15 DLMM Pro wallets by cumulative LP fees earned",
    });

    // Subtle vertical gridlines (0%, 25%, 50%, 75%, 100% of maxFee)
    for (let i = 0; i <= 4; i += 1) {
      const frac = i / 4;
      const x = leftPad + frac * plotW;
      svg.appendChild(elSvg("line", {
        x1: x,
        y1: topPad - 4,
        x2: x,
        y2: height - bottomPad,
        class: "chart-grid-line",
      }));
      const tickVal = maxFee * frac;
      svg.appendChild(elSvg("text", {
        x,
        y: height - 7,
        "text-anchor": i === 0 ? "start" : i === 4 ? "end" : "middle",
        class: "chart-axis-text",
      }, i === 0 ? "$0" : fmtCompactUsd(tickVal)));
    }

    top.forEach((w, idx) => {
      const fees = Number(w.all_time_fees_usd || 0);
      const pnl = Number(w.total_pnl_usd || 0);
      const yCenter = topPad + idx * rowH + rowH / 2;
      const barH = 15;
      const barY = yCenter - barH / 2;
      const barW = Math.max(3, (fees / maxFee) * plotW);
      const isWl = w.whitelisted === true;
      const isNonWl = w.whitelisted === false;

      const rowGroup = elSvg("g", {
        class: "chart-bar-row",
        tabindex: "0",
        role: "button",
        "aria-label": `Rank ${idx + 1}: ${w.wallet}, ${fmtExactUsd(fees)} fees`,
      });

      // Invisible full-width hit target
      rowGroup.appendChild(elSvg("rect", {
        x: 0,
        y: yCenter - rowH / 2,
        width,
        height: rowH,
        rx: 4,
        class: "chart-row-hit",
      }));

      // Rank
      rowGroup.appendChild(elSvg("text", {
        x: 24,
        y: yCenter + 4,
        "text-anchor": "end",
        class: "chart-rank-text",
      }, `${idx + 1}`));

      // Address label
      rowGroup.appendChild(elSvg("text", {
        x: 34,
        y: yCenter + 4,
        class: `chart-addr-text ${isNonWl ? "is-nonwl" : ""}`,
      }, shortAddr(w.wallet)));

      // No-WL pill badge directly on chart for instant visibility
      if (isNonWl) {
        rowGroup.appendChild(elSvg("rect", {
          x: 120,
          y: yCenter - 7.5,
          width: 42,
          height: 15,
          rx: 3,
          class: "chart-nowl-bg",
        }));
        rowGroup.appendChild(elSvg("text", {
          x: 141,
          y: yCenter + 3.5,
          "text-anchor": "middle",
          class: "chart-nowl-text",
        }, "No WL"));
      }

      // Bar background track
      rowGroup.appendChild(elSvg("rect", {
        x: leftPad,
        y: barY,
        width: plotW,
        height: barH,
        rx: 3,
        class: "chart-bar-track",
      }));

      // Value bar
      const barCls = isWl ? "bar-wl" : isNonWl ? "bar-nonwl" : "bar-unk";
      rowGroup.appendChild(elSvg("rect", {
        x: leftPad,
        y: barY,
        width: barW,
        height: barH,
        rx: 3,
        class: `chart-bar-fill ${barCls}`,
      }));

      // Right-side USD label
      rowGroup.appendChild(elSvg("text", {
        x: width - 6,
        y: yCenter + 4,
        "text-anchor": "end",
        class: "chart-val-text",
      }, fmtExactUsd(fees)));

      const showTip = (clientX, clientY) => {
        const sharePct = totalFees > 0 ? ((fees / totalFees) * 100).toFixed(1) : "0.0";
        const wlText = isWl ? "Yes (UI Whitelist)" : isNonWl ? "No (Permissionless)" : "Unchecked";
        const wlCls = isWl ? "is-green" : isNonWl ? "is-ember" : "";
        const pnlCls = pnl > 0 ? "is-green" : pnl < 0 ? "is-rose" : "";
        setTooltipRows(
          tooltipEl,
          `#${idx + 1} · ${shortAddr(w.wallet)}`,
          [
            ["Fees printed", `${fmtExactUsd(fees)} (${sharePct}%)`, "is-cyan"],
            ["Total PnL", pnl === 0 ? "$0.00" : fmtExactUsd(pnl, true), pnlCls],
            ["UI whitelist", wlText, wlCls],
            ["Positions", `${w.lp_positions || 0} open · ${w.closed_positions || 0} closed`, ""],
            ["Pools created", String(w.pools_created || 0), ""],
          ],
          "Click to inspect wallet in table"
        );
        positionTooltip(tooltipEl, stageEl, clientX, clientY);
      };

      rowGroup.addEventListener("mousemove", (e) => showTip(e.clientX, e.clientY));
      rowGroup.addEventListener("mouseenter", (e) => showTip(e.clientX, e.clientY));
      rowGroup.addEventListener("mouseleave", () => {
        tooltipEl.hidden = true;
      });
      rowGroup.addEventListener("click", () => {
        if (onSelectWallet) onSelectWallet(w.wallet);
      });
      rowGroup.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (onSelectWallet) onSelectWallet(w.wallet);
        }
      });

      svg.appendChild(rowGroup);
    });

    stageEl.appendChild(svg);
  }

  function renderConcentrationChart(stageEl, tooltipEl, wallets) {
    const earners = [...wallets]
      .filter((w) => Number(w.all_time_fees_usd || 0) > 0)
      .sort((a, b) => Number(b.all_time_fees_usd || 0) - Number(a.all_time_fees_usd || 0));

    stageEl.replaceChildren();
    if (!earners.length) {
      const empty = document.createElement("div");
      empty.className = "chart-empty";
      empty.textContent = "No fee-earning wallets in snapshot.";
      stageEl.appendChild(empty);
      return;
    }

    const totalFees = earners.reduce((acc, w) => acc + Number(w.all_time_fees_usd || 0), 0);
    const n = earners.length;
    const points = [{ k: 0, cum: 0, pctW: 0, pctF: 0 }];
    let running = 0;
    earners.forEach((w, idx) => {
      running += Number(w.all_time_fees_usd || 0);
      const k = idx + 1;
      points.push({
        k,
        cum: running,
        pctW: (k / n) * 100,
        pctF: totalFees > 0 ? (running / totalFees) * 100 : 0,
      });
    });

    const width = 720;
    const height = 413;
    const padL = 54;
    const padR = 24;
    const padT = 26;
    const padB = 46;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const xOf = (pctW) => padL + (pctW / 100) * plotW;
    const yOf = (pctF) => padT + (1 - pctF / 100) * plotH;

    const svg = elSvg("svg", {
      viewBox: `0 0 ${width} ${height}`,
      class: "analytics-svg",
      role: "img",
      "aria-label": "Cumulative fee concentration curve across ranked fee-earning wallets",
    });

    const defs = elSvg("defs");
    const grad = elSvg("linearGradient", { id: "dlmmFeeGrad", x1: "0", y1: "0", x2: "0", y2: "1" });
    grad.appendChild(elSvg("stop", { offset: "0%", "stop-color": "#38bdf8", "stop-opacity": "0.32" }));
    grad.appendChild(elSvg("stop", { offset: "100%", "stop-color": "#38bdf8", "stop-opacity": "0.02" }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    // Horizontal gridlines (0%..100%)
    for (let p = 0; p <= 100; p += 25) {
      const y = yOf(p);
      svg.appendChild(elSvg("line", {
        x1: padL,
        y1: y,
        x2: width - padR,
        y2: y,
        class: "chart-grid-line",
      }));
      svg.appendChild(elSvg("text", {
        x: padL - 10,
        y: y + 4,
        "text-anchor": "end",
        class: "chart-axis-text",
      }, `${p}%`));
    }

    // Vertical gridlines (0%..100% of fee earners)
    for (let p = 0; p <= 100; p += 25) {
      const x = xOf(p);
      svg.appendChild(elSvg("line", {
        x1: x,
        y1: padT,
        x2: x,
        y2: padT + plotH,
        class: "chart-grid-line",
      }));
      const kLabel = p === 0 ? "0" : `${Math.round((p / 100) * n)} (${p}%)`;
      svg.appendChild(elSvg("text", {
        x,
        y: padT + plotH + 18,
        "text-anchor": p === 0 ? "start" : p === 100 ? "end" : "middle",
        class: "chart-axis-text",
      }, kLabel));
    }

    svg.appendChild(elSvg("text", {
      x: padL + plotW / 2,
      y: height - 8,
      "text-anchor": "middle",
      class: "chart-axis-caption",
    }, `Top ranked fee-earning wallets (${n} wallets with >$0 fees)`));

    // Equality baseline
    svg.appendChild(elSvg("line", {
      x1: xOf(0),
      y1: yOf(0),
      x2: xOf(100),
      y2: yOf(100),
      class: "chart-equality-line",
    }));
    svg.appendChild(elSvg("text", {
      x: xOf(64),
      y: yOf(58),
      class: "chart-equality-label",
      transform: `rotate(-25 ${xOf(64)} ${yOf(58)})`,
    }, "Equal split baseline"));

    // Area & line path
    const coords = points.map((pt) => `${xOf(pt.pctW).toFixed(2)},${yOf(pt.pctF).toFixed(2)}`);
    const lineD = `M ${coords.join(" L ")}`;
    const areaD = `${lineD} L ${xOf(100).toFixed(2)},${yOf(0).toFixed(2)} L ${xOf(0).toFixed(2)},${yOf(0).toFixed(2)} Z`;

    svg.appendChild(elSvg("path", { d: areaD, fill: "url(#dlmmFeeGrad)" }));
    svg.appendChild(elSvg("path", { d: lineD, class: "chart-curve-line" }));

    // Key Pareto milestones (Top 10, Top 20, Top 50, Top 100)
    [10, 20, 50, 100].forEach((k) => {
      if (k >= points.length) return;
      const pt = points[k];
      const cx = xOf(pt.pctW);
      const cy = yOf(pt.pctF);
      svg.appendChild(elSvg("circle", {
        cx,
        cy,
        r: k === 10 ? 4.5 : 3.5,
        class: k === 10 ? "chart-milestone-accent" : "chart-milestone-dot",
      }));
      const dx = k === 10 ? 10 : k === 20 ? 10 : 8;
      const dy = k === 10 ? 12 : k === 20 ? 14 : 14;
      svg.appendChild(elSvg("text", {
        x: cx + dx,
        y: cy + dy,
        class: "chart-milestone-text",
      }, `Top ${k}: ${pt.pctF.toFixed(1)}%`));
    });

    // Interactive hover overlay
    const hoverLine = elSvg("line", {
      x1: padL,
      y1: padT,
      x2: padL,
      y2: padT + plotH,
      class: "chart-crosshair",
      visibility: "hidden",
    });
    const hoverDot = elSvg("circle", {
      cx: padL,
      cy: padT + plotH,
      r: 5,
      class: "chart-hover-dot",
      visibility: "hidden",
    });
    const overlay = elSvg("rect", {
      x: padL,
      y: padT,
      width: plotW,
      height: plotH,
      fill: "transparent",
      class: "chart-hover-overlay",
    });

    const handleMove = (e) => {
      const rect = svg.getBoundingClientRect();
      const scaleX = width / Math.max(rect.width, 1);
      const svgX = (e.clientX - rect.left) * scaleX;
      const clampedFrac = Math.max(0, Math.min(1, (svgX - padL) / plotW));
      const idx = Math.max(1, Math.min(n, Math.round(clampedFrac * n)));
      const pt = points[idx];
      const cx = xOf(pt.pctW);
      const cy = yOf(pt.pctF);

      hoverLine.setAttribute("x1", cx);
      hoverLine.setAttribute("x2", cx);
      hoverLine.setAttribute("visibility", "visible");
      hoverDot.setAttribute("cx", cx);
      hoverDot.setAttribute("cy", cy);
      hoverDot.setAttribute("visibility", "visible");

      setTooltipRows(
        tooltipEl,
        `Top ${pt.k} wallets (${pt.pctW.toFixed(1)}% of earners)`,
        [
          ["Cumulative fees", fmtExactUsd(pt.cum), "is-cyan"],
          ["Share of all fees", `${pt.pctF.toFixed(1)}%`, "is-green"],
          [`Wallet #${pt.k}`, `${shortAddr(earners[pt.k - 1].wallet)} (${fmtExactUsd(earners[pt.k - 1].all_time_fees_usd)})`, ""],
        ]
      );
      positionTooltip(tooltipEl, stageEl, e.clientX, e.clientY);
    };

    overlay.addEventListener("mousemove", handleMove);
    overlay.addEventListener("mouseleave", () => {
      hoverLine.setAttribute("visibility", "hidden");
      hoverDot.setAttribute("visibility", "hidden");
      tooltipEl.hidden = true;
    });

    svg.append(hoverLine, hoverDot, overlay);
    stageEl.appendChild(svg);
  }

  function buildSegmentedCard(title, subtitle, segments, onSegmentClick = null) {
    const card = document.createElement("div");
    card.className = "cohort-card";

    const head = document.createElement("div");
    head.className = "cohort-head";
    const hTitle = document.createElement("span");
    hTitle.className = "cohort-title";
    hTitle.textContent = title;
    const hSub = document.createElement("span");
    hSub.className = "cohort-sub mono";
    hSub.textContent = subtitle;
    head.append(hTitle, hSub);

    const bar = document.createElement("div");
    bar.className = "seg-bar";
    const total = segments.reduce((acc, s) => acc + s.value, 0) || 1;
    for (const seg of segments) {
      const pct = (seg.value / total) * 100;
      if (pct <= 0) continue;
      const chunk = document.createElement("div");
      chunk.className = `seg-chunk ${seg.cls}`;
      chunk.style.width = `${pct.toFixed(2)}%`;
      chunk.title = `${seg.label}: ${seg.display} (${pct.toFixed(1)}%)`;
      bar.appendChild(chunk);
    }

    const legend = document.createElement("div");
    legend.className = "cohort-legend";
    for (const seg of segments) {
      if (seg.value <= 0 && !seg.alwaysShow) continue;
      const pct = (seg.value / total) * 100;
      const row = document.createElement(seg.filterAction && onSegmentClick ? "button" : "div");
      if (row.tagName === "BUTTON") {
        row.type = "button";
        row.className = "cohort-row is-clickable";
        row.addEventListener("click", () => onSegmentClick(seg.filterAction));
      } else {
        row.className = "cohort-row";
      }

      const left = document.createElement("span");
      left.className = "cohort-item-left";
      const dot = document.createElement("span");
      dot.className = `legend-dot ${seg.cls}`;
      const lbl = document.createElement("span");
      lbl.textContent = seg.label;
      left.append(dot, lbl);

      const right = document.createElement("span");
      right.className = "cohort-item-val mono";
      right.textContent = `${seg.display} (${pct.toFixed(1)}%)`;

      row.append(left, right);
      legend.appendChild(row);
    }

    card.append(head, bar, legend);
    return card;
  }

  function renderCohortRail(railEl, data, callbacks) {
    const ws = data.wallets || [];
    const totalFees = ws.reduce((acc, w) => acc + Number(w.all_time_fees_usd || 0), 0);

    const wlFees = ws.filter((w) => w.whitelisted === true).reduce((a, w) => a + Number(w.all_time_fees_usd || 0), 0);
    const nwlEoaFees = ws
      .filter((w) => w.whitelisted === false && w.account_type === "EOA")
      .reduce((a, w) => a + Number(w.all_time_fees_usd || 0), 0);
    const nwlPdaFees = ws
      .filter((w) => w.whitelisted === false && String(w.account_type || "").startsWith("PDA/"))
      .reduce((a, w) => a + Number(w.all_time_fees_usd || 0), 0);
    const nwlOtherFees = Math.max(0, totalFees - wlFees - nwlEoaFees - nwlPdaFees);

    const creators = ws.filter((w) => (w.pools_created || 0) > 0);
    const cWl = creators.filter((w) => w.whitelisted === true).length;
    const cNwl = creators.filter((w) => w.whitelisted === false).length;
    const cUnk = Math.max(0, creators.length - cWl - cNwl);

    const lps = ws.filter((w) => (w.lp_positions || 0) > 0 || (w.closed_positions || 0) > 0);
    const lpProf = lps.filter((w) => Number(w.total_pnl_usd || 0) > 0).length;
    const lpLoss = lps.filter((w) => Number(w.total_pnl_usd || 0) < 0).length;
    const lpZero = Math.max(0, lps.length - lpProf - lpLoss);

    railEl.replaceChildren();

    railEl.appendChild(buildSegmentedCard(
      "Tracked LP fees by UI access",
      fmtCompactUsd(totalFees),
      [
        { label: "UI whitelisted", value: wlFees, display: fmtCompactUsd(wlFees), cls: "seg-emerald", filterAction: "whitelisted", alwaysShow: true },
        { label: "Non-WL EOA (SDK / bots)", value: nwlEoaFees, display: fmtCompactUsd(nwlEoaFees), cls: "seg-ember", alwaysShow: true },
        { label: "Non-WL PDA (HawkFi / CPI)", value: nwlPdaFees, display: fmtCompactUsd(nwlPdaFees), cls: "seg-amber", alwaysShow: true },
        { label: "Other / pending", value: nwlOtherFees, display: fmtCompactUsd(nwlOtherFees), cls: "seg-muted" },
      ],
      callbacks?.onApplyFilter
    ));

    railEl.appendChild(buildSegmentedCard(
      "Pool creators (~99% pools covered)",
      `${creators.length} creators`,
      [
        { label: "UI whitelisted", value: cWl, display: String(cWl), cls: "seg-emerald", filterAction: "creators", alwaysShow: true },
        { label: "No UI whitelist", value: cNwl, display: String(cNwl), cls: "seg-ember", filterAction: "creators", alwaysShow: true },
        { label: "Pending check", value: cUnk, display: String(cUnk), cls: "seg-muted" },
      ],
      callbacks?.onApplyFilter
    ));

    railEl.appendChild(buildSegmentedCard(
      "LP wallet PnL outcomes",
      `${lps.length} LPs`,
      [
        { label: "Net profitable", value: lpProf, display: String(lpProf), cls: "seg-emerald", filterAction: "lp_any", alwaysShow: true },
        { label: "Net loss", value: lpLoss, display: String(lpLoss), cls: "seg-rose", filterAction: "lp_any", alwaysShow: true },
        { label: "Flat / $0", value: lpZero, display: String(lpZero), cls: "seg-muted" },
      ],
      callbacks?.onApplyFilter
    ));

    const note = document.createElement("p");
    note.className = "cohort-footnote";
    note.textContent =
      "Live stats computed from indexed wallets (swappers excluded; Dec 1–14 fast closes partially sampled; aggregate USD PnL omitted due to datapi outliers).";
    railEl.appendChild(note);
  }

  function setLegendChips(legendEl, items) {
    if (!legendEl) return;
    legendEl.replaceChildren();
    for (const [label, dotCls] of items) {
      const chip = document.createElement("span");
      chip.className = "legend-chip";
      const dot = document.createElement("span");
      dot.className = `legend-dot ${dotCls}`;
      chip.append(dot, document.createTextNode(label));
      legendEl.appendChild(chip);
    }
  }

  function render(data, activeTab, callbacks = {}) {
    const stageEl = document.getElementById("chartStage");
    const tooltipEl = document.getElementById("chartTooltip");
    const railEl = document.getElementById("cohortRail");
    const subtitleEl = document.getElementById("chartSubtitle");
    const legendEl = document.getElementById("chartLegend");
    if (!stageEl || !railEl || !data) return;

    const wallets = data.wallets || [];
    if (tooltipEl) tooltipEl.hidden = true;

    if (activeTab === "concentration") {
      if (subtitleEl) {
        subtitleEl.textContent = "Cumulative share of all-time tracked LP fees across ranked wallets (dashed diagonal = equal split).";
      }
      setLegendChips(legendEl, [
        ["Cumulative fee share", "seg-cyan"],
        ["Top 10 threshold", "seg-ember"],
      ]);
      renderConcentrationChart(stageEl, tooltipEl, wallets);
    } else {
      if (subtitleEl) {
        subtitleEl.textContent = "Highest cumulative LP fee earners on DLMM Pro. Ember bars highlight wallets without UI whitelist.";
      }
      setLegendChips(legendEl, [
        ["UI Whitelisted", "seg-emerald"],
        ["No UI Whitelist", "seg-ember"],
      ]);
      renderTopEarnersChart(stageEl, tooltipEl, wallets, callbacks.onSelectWallet);
    }

    renderCohortRail(railEl, data, callbacks);
  }

  window.DlmmCharts = { render };
})();
