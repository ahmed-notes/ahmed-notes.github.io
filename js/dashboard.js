/* لوحة النشر: يقرأ /data.json ويعرضه. كل النصوص تُدرج كنص فقط (بدون innerHTML). */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function h(tag, props, kids) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === "class") e.className = props[k];
      else if (k === "text") e.textContent = props[k];
      else if (k === "style") Object.keys(props[k]).forEach(function (p) { e.style.setProperty(p, props[k][p]); });
      else e.setAttribute(k, props[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }

  /* theme (shared with the main site) */
  var root = document.documentElement;
  try { var saved = localStorage.getItem("theme"); if (saved) root.setAttribute("data-theme", saved); } catch (e) {}
  $("#themeBtn").addEventListener("click", function () {
    var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem("theme", next); } catch (e) {}
  });
  $("#year").textContent = new Date().getFullYear();

  var PLATFORMS = {
    youtube:   { name: "يوتيوب",   ico: "▶", color: "#ff5a5a" },
    instagram: { name: "إنستغرام", ico: "◎", color: "#e1306c" },
    tiktok:    { name: "تيك توك",  ico: "♪", color: "#25f4ee" },
    facebook:  { name: "فيسبوك",   ico: "f", color: "#4d9fff" },
    x:         { name: "إكس",      ico: "𝕏", color: "#b9c2d0" }
  };
  var ORDER = ["youtube", "instagram", "tiktok", "facebook", "x"];
  var STATUS = {
    connected:    { t: "متصل",         c: "#34d399" },
    review:       { t: "قيد المراجعة", c: "#fbbf24" },
    limited:      { t: "محدود",        c: "#fbbf24" },
    disconnected: { t: "غير متصل",     c: "#f87171" },
    unknown:      { t: "غير معروف",    c: "#9aa6c7" }
  };
  function st(s) { return STATUS[s] || STATUS.unknown; }
  function plat(k) { return PLATFORMS[k] || { name: k, ico: "•", color: "#9aa6c7" }; }
  function ok(url) { return typeof url === "string" && /^https:\/\//.test(url); }

  function empty(t, d) {
    return h("div", { class: "empty-state reveal in" }, [
      h("span", { class: "ring" }), h("h3", { text: t }), h("p", { class: "muted", text: d })
    ]);
  }

  function platCard(k, info) {
    info = info || {};
    var p = plat(k), s = st(info.status);
    var kids = [
      h("div", { class: "plat-ico", text: p.ico, style: { "--pc": p.color } }),
      h("h3", { text: p.name }),
      h("span", { class: "st-badge", text: s.t, style: { "--sc": s.c } })
    ];
    if (info.handle) kids.push(h("p", { class: "muted plat-handle", text: "@" + info.handle }));
    if (ok(info.url)) kids.push(h("a", { class: "plat-link", href: info.url, target: "_blank", rel: "noopener noreferrer", text: "الصفحة ↗" }));
    (info.accounts || []).forEach(function (a) {
      if (a && ok(a.url)) kids.push(h("a", { class: "plat-link", href: a.url, target: "_blank", rel: "noopener noreferrer", text: (a.name || "صفحة") + " ↗" }));
    });
    if (info.note) kids.push(h("p", { class: "muted plat-note", text: info.note }));
    if (lastData) {
      var cnt = 0;
      ["published", "scheduled", "queue"].forEach(function (lst) {
        ((lastData || {})[lst] || []).forEach(function (p2) {
          if ((p2.links && p2.links[k]) || (p2.platforms || []).indexOf(k) >= 0 || (p2.notes && p2.notes[k])) cnt++;
        });
      });
      if (cnt) kids.push(h("p", { class: "muted plat-count", text: cnt + (cnt === 1 ? " منشور" : cnt === 2 ? " منشوران" : cnt <= 10 ? " منشورات" : " منشورًا") }));
    }
    var card = h("div", { class: "plat reveal in", role: "button", tabindex: "0", "aria-pressed": activePlat === k ? "true" : "false", "aria-label": "فلترة حسب " + p.name + " — اضغط للتبديل", style: { "--pc": p.color } }, kids);
    if (activePlat === k) card.classList.add("on");
    function togglePlat() {
      activePlat = activePlat === k ? "" : k;
      if (lastData) render(lastData);
    }
    card.addEventListener("click", togglePlat);
    card.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); togglePlat(); }
    });
    return card;
  }

  function relOf(ts) {
    try {
      var dt = new Date(ts);
      if (isNaN(dt)) return "";
      var sec = Math.round((Date.now() - dt.getTime()) / 1000);
      var rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
      var a = Math.abs(sec);
      var unit = a < 3600 ? "minute" : a < 86400 ? "hour" : "day";
      var val = unit === "minute" ? Math.round(a / 60) : unit === "hour" ? Math.round(a / 3600) : Math.round(a / 86400);
      if (a < 60) return "الآن";
      return rtf.format(sec > 0 ? -val : val, unit);
    } catch (e) { return ""; }
  }

  function fmtDay(dateStr) {
    if (!dateStr) return "";
    try {
      var dt = new Date(dateStr);
      if (isNaN(dt)) return dateStr;
      return dt.toLocaleDateString("ar", { weekday: "long", day: "numeric", month: "numeric", year: "numeric" });
    } catch (e) { return dateStr; }
  }

  function isToday(dateStr) {
    if (!dateStr) return false;
    var d = new Date(), pad = function (n) { return String(n).padStart(2, "0"); };
    return dateStr.indexOf(d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())) === 0;
  }

  function chip(k, url, note) {
    var p = plat(k);
    var label = p.name + (note ? " • " + note : "");
    if (ok(url)) {
      return h("a", { class: "pchip", href: url, target: "_blank", rel: "noopener noreferrer", style: { "--pc": p.color } },
        [h("span", { class: "p-ico", text: p.ico }), label]);
    }
    return h("span", { class: "pchip off", style: { "--pc": p.color } },
      [h("span", { class: "p-ico", text: p.ico }), label]);
  }

  function postCard(p, opts) {
    opts = opts || {};
    var chipsBox = h("div", { class: "chips", style: { margin: "10px 0 0" } });
    if (p.links || p.notes) {
      ORDER.forEach(function (k) {
        var url = p.links && p.links[k];
        var note = p.notes && p.notes[k];
        if (url || note) chipsBox.appendChild(chip(k, url, note));
      });
    }
    (p.platforms || []).forEach(function (k) { chipsBox.appendChild(chip(k, null, null)); });
    var head = h("div", { class: "p-top" }, [
      h("div", null, [
        h("h3", { text: p.title || p.id || "عنصر" }),
        h("small", { class: "muted", dir: "auto", text: [p.id, fmtDay(p.date), p.kind].filter(Boolean).join(" • ") })
      ]),
      opts.best ? h("span", { class: "best-badge", text: "★ الأفضل" }) : null,
      isToday(p.date) ? h("span", { class: "new-badge", text: "جديد" }) : null
    ]);
    var kids = [head, chipsBox];
    if (p.reason) kids.push(h("p", { class: "fail-reason", text: p.reason }));
    if (p.message) kids.push(h("p", { class: "fail-reason", text: p.message }));
    if (p.reason || p.message) {
      var errTxt = (p.reason || p.message) + (p.ts ? " (" + p.ts + ")" : "");
      var cp = h("button", { type: "button", class: "post-link err-copy", text: "نسخ الخطأ", title: "نسخ نص الخطأ" });
      cp.addEventListener("click", function () {
        if (navigator.clipboard) navigator.clipboard.writeText(errTxt).then(function () { cp.textContent = "نُسخ ✓"; setTimeout(function () { cp.textContent = "نسخ الخطأ"; }, 1200); });
      });
      kids.push(cp);
    }
    if (p.ts) {
      var relTs = relOf(p.ts);
      kids.push(h("p", { class: "err-when", text: p.ts + (relTs ? " (" + relTs + ")" : "") }));
    }
    if (p.id) {
      var linkBtn = h("button", { type: "button", class: "post-link", title: "نسخ رابط المنشور", "aria-label": "نسخ رابط المنشور " + p.id, text: "#" });
      linkBtn.addEventListener("click", function () {
        var url = location.origin + location.pathname + "#post-" + p.id;
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { linkBtn.textContent = "✓"; setTimeout(function () { linkBtn.textContent = "#"; }, 1200); });
      });
      kids.push(linkBtn);
    }
    var art = h("article", { class: "post reveal in", role: "listitem" }, kids);
    if (p.id) art.id = "post-" + p.id;
    return art;
  }

  function kpi(n, label, target) {
    var li = h("li", { role: "button", tabindex: "0", "aria-label": label + " " + n + " — اذهب إلى القسم" }, [h("b", { text: String(n) }), h("span", { text: label })]);
    function go() {
      var sec = document.getElementById(target);
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    li.addEventListener("click", go);
    li.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); }
    });
    return li;
  }

  function fill(id, items, render, emptyTitle, emptyDesc) {
    var box = $(id);
    box.setAttribute("role", "list");
    box.textContent = "";
    if (searchTerm && (!items || !items.length)) {
      emptyTitle = "لا نتائج مطابقة للبحث";
      emptyDesc = "جرّب كلمات أخرى، أو امسح الفلاتر من الأعلى.";
    }
    if (!items || !items.length) { box.appendChild(empty(emptyTitle, emptyDesc)); return; }
    items.forEach(function (p) { box.appendChild(render(p)); });
  }

  var lastData = null, activeKind = "", activePlat = "", searchTerm = "", sortNewest = true, todayOnly = false;
  function todayMatch(p) { return !todayOnly || isToday(p.date); }
  function anyFilter() { return !!(activeKind || activePlat || searchTerm || todayOnly || !sortNewest); }
  function syncHash() {
    var parts = [];
    if (activeKind) parts.push("kind=" + encodeURIComponent(activeKind));
    if (activePlat) parts.push("plat=" + encodeURIComponent(activePlat));
    if (searchTerm) parts.push("q=" + encodeURIComponent(searchTerm));
    if (todayOnly) parts.push("today=1");
    if (!sortNewest) parts.push("sort=old");
    var hsh = parts.length ? "#" + parts.join("&") : location.pathname + location.search;
    try { history.replaceState(null, "", hsh); } catch (e) {}
    try { localStorage.setItem("dashFilters", JSON.stringify({ kind: activeKind, plat: activePlat, q: searchTerm, today: todayOnly, sort: sortNewest ? "new" : "old" })); } catch (e) {}
    var rb = $("#resetFilters"); if (rb) rb.hidden = !anyFilter();
  }
  function readHash() {
    var h = location.hash.replace(/^#/, "");
    if (!h || h.indexOf("=") < 0) {
      try {
        var saved = JSON.parse(localStorage.getItem("dashFilters") || "null");
        if (saved) {
          activeKind = saved.kind || ""; activePlat = saved.plat || "";
          searchTerm = (saved.q || "").toLowerCase();
          var sb0 = $("#dashSearch"); if (sb0 && saved.q) sb0.value = saved.q;
          todayOnly = saved.today === true || saved.today === "1";
          sortNewest = saved.sort !== "old";
          var st0 = $("#sortToggle"); if (st0 && !sortNewest) st0.textContent = "الترتيب: الأقدم";
          var td0 = $("#todayToggle"); if (td0 && todayOnly) td0.setAttribute("aria-pressed", "true");
        }
      } catch (e) {}
      return;
    }
    h.split("&").forEach(function (kv) {
      var p2 = kv.split("="), k = p2[0], v = decodeURIComponent(p2[1] || "");
      if (k === "kind") activeKind = v;
      else if (k === "plat") activePlat = v;
      else if (k === "q") { searchTerm = v.toLowerCase(); var sb = $("#dashSearch"); if (sb) sb.value = v; }
      else if (k === "today") todayOnly = v === "1";
      else if (k === "sort") sortNewest = v !== "old";
    });
  }
  function titleMatch(p) {
    if (!searchTerm) return true;
    return (p.title || "").toLowerCase().indexOf(searchTerm) >= 0;
  }
  function platMatch(p) {
    if (!activePlat) return true;
    return !!(p.links && p.links[activePlat]) || (p.platforms || []).indexOf(activePlat) >= 0 || !!(p.notes && p.notes[activePlat]);
  }
  function kindMatch(p) { return !activeKind || p.kind === activeKind; }
  function buildFilter(d) {
    var box = $("#kindFilter");
    if (!box) return;
    var kinds = [];
    ["published", "scheduled", "queue", "failed"].forEach(function (k) {
      (d[k] || []).forEach(function (p) { if (p.kind && kinds.indexOf(p.kind) < 0) kinds.push(p.kind); });
    });
    var counts = {};
    ["published", "scheduled", "queue", "failed"].forEach(function (k) {
      (d[k] || []).forEach(function (p) { if (p.kind) counts[p.kind] = (counts[p.kind] || 0) + 1; });
    });
    var total = 0; kinds.forEach(function (k) { total += counts[k] || 0; });
    box.textContent = "";
    if (!kinds.length) { box.hidden = true; return; }
    box.hidden = false;
    function mk(label, val) {
      var b = h("button", { type: "button", class: "kchip" + (activeKind === val ? " on" : ""), "aria-pressed": activeKind === val ? "true" : "false", text: label });
      b.addEventListener("click", function () { activeKind = val; if (lastData) render(lastData); });
      return b;
    }
    box.appendChild(mk("الكل " + total, ""));
    kinds.forEach(function (k) { box.appendChild(mk(k + " " + (counts[k] || 0), k)); });
  }

  function render(d) {
    lastData = d;
    buildFilter(d);
    var plats = $("#plats");
    plats.textContent = "";
    ORDER.forEach(function (k) { plats.appendChild(platCard(k, (d.platforms || {})[k])); });

    var pubArr = (d.published || []).slice();
    var pub = sortNewest ? pubArr.reverse() : pubArr, sch = d.scheduled || [], q = d.queue || [], fail = d.failed || [];
    var kpis = $("#kpis");
    kpis.textContent = "";
    var week = 0, nowT = Date.now();
    pub.forEach(function (p) { try { var dt = new Date(p.date); if (!isNaN(dt) && nowT - dt.getTime() < 7 * 86400000) week++; } catch (e) {} });
    [kpi(pub.length, "منشور", "sec-pub"), kpi(sch.length, "مجدول", "sec-sch"), kpi(q.length, "في الانتظار", "sec-queue"), kpi(fail.length, "فاشل", "sec-fail"), kpi(week, "هذا الأسبوع", "sec-pub")]
      .forEach(function (li) { kpis.appendChild(li); });

    var chart = $("#kindChart");
    if (chart) {
      chart.textContent = "";
      var kc2 = {};
      pub.concat(sch, q).forEach(function (p) { if (p.kind) kc2[p.kind] = (kc2[p.kind] || 0) + 1; });
      var maxK = Math.max.apply(null, [1].concat(Object.keys(kc2).map(function (k) { return kc2[k]; })));
      Object.keys(kc2).forEach(function (k) {
        chart.appendChild(h("div", { class: "kc-row" }, [
          h("span", { class: "kc-label", text: k }),
          h("span", { class: "kc-bar", style: { width: Math.round((kc2[k] / maxK) * 100) + "%" } }),
          h("span", { class: "kc-num", text: String(kc2[k]) })
        ]));
      });
      chart.hidden = !Object.keys(kc2).length;
      if (!chart.hidden) {
        chart.setAttribute("role", "img");
        chart.setAttribute("aria-label", "توزيع أنواع المحتوى: " + Object.keys(kc2).map(function (k) { return k + " " + kc2[k]; }).join("، "));
      }
    }

    fill("#best", pub.filter(function (p) { return p.best; }).filter(kindMatch).filter(platMatch).filter(titleMatch).filter(todayMatch),
      function (p) { return postCard(p, { best: true }); },
      "لم يُحدَّد أفضل محتوى بعد", "سيظهر هنا المحتوى الأعلى أداءً عند تحديده.");
    fill("#published", pub.filter(kindMatch).filter(platMatch).filter(titleMatch).filter(todayMatch), function (p) { return postCard(p); },
      "لا منشورات بعد", "ستظهر هنا المنشورات مع روابطها وتواريخها.");
    fill("#scheduled", sch.filter(kindMatch).filter(platMatch).filter(titleMatch).filter(todayMatch), function (p) { return postCard(p); },
      "لا شيء مجدولًا", "ستظهر هنا المنشورات المجدولة القادمة.");
    fill("#queue", q.filter(kindMatch).filter(platMatch).filter(titleMatch).filter(todayMatch), function (p) { return postCard(p); },
      "القائمة فارغة", "ستظهر هنا العناصر بانتظار الجدولة أو النشر.");
    fill("#failed", fail.filter(kindMatch).filter(platMatch).filter(titleMatch).filter(todayMatch), function (p) { return postCard(p); },
      "لا فشل", "أي نشر فاشل سيظهر هنا مع السبب.");
    fill("#errors", (d.errors || []).filter(kindMatch).filter(platMatch).filter(titleMatch).filter(todayMatch), function (p) { return postCard(p); },
      "لا أخطاء", "سجل الأخطاء فارغ حاليًا.");

    var spark = $("#sparkline");
    if (spark) {
      spark.textContent = "";
      var days = [];
      for (var di = 6; di >= 0; di--) {
        var d0 = new Date(); d0.setDate(d0.getDate() - di);
        var key = d0.toISOString().slice(0, 10);
        var c = pub.filter(function (p) { try { return new Date(p.date).toISOString().slice(0, 10) === key; } catch (e) { return false; } }).length;
        days.push(c);
      }
      var mx = Math.max.apply(null, [1].concat(days));
      days.forEach(function (c2) {
        spark.appendChild(h("span", { class: "sp-bar", style: { height: Math.max(8, Math.round((c2 / mx) * 28)) + "px" }, title: c2 + (c2 === 1 ? " منشور" : " منشورات") }));
      });
      spark.setAttribute("role", "img");
      spark.setAttribute("aria-label", "منشورات آخر 7 أيام بالترتيب: " + days.join("، "));
    }
    var streak = $("#streak");
    if (streak) {
      var st2 = 0, probe = new Date();
      if (!pub.some(function (p) { try { return new Date(p.date).toDateString() === probe.toDateString(); } catch (e) { return false; } })) probe.setDate(probe.getDate() - 1);
      while (pub.some(function (p) { try { return new Date(p.date).toDateString() === probe.toDateString(); } catch (e) { return false; } })) { st2++; probe.setDate(probe.getDate() - 1); }
      streak.textContent = st2 > 1 ? "سلسلة النشر: " + st2 + " أيام متتالية" : "";
    }
    var todaySch = $("#todaySch");
    if (todaySch) {
      var ts2 = sch.filter(function (p) { return isToday(p.date); }).length;
      todaySch.textContent = ts2 ? "مجدول اليوم: " + ts2 + (ts2 === 1 ? " منشور" : " منشورات") : "";
    }
    var hid = $("#hiddenCount");
    if (hid) {
      var visP = pub.filter(kindMatch).filter(platMatch).filter(titleMatch).filter(todayMatch).length;
      hid.textContent = anyFilter() && visP < pub.length ? "مخفي بالفلاتر: " + (pub.length - visP) : "";
    }

    var lp = $("#lastPost");
    if (lp) {
      if (pub.length) {
        var newest = sortNewest ? pub[0] : pub[pub.length - 1];
        var rel3 = newest.date ? relOf(newest.date) : "";
        lp.textContent = "آخر منشور: " + (newest.title || newest.id || "") + (rel3 ? " (" + rel3 + ")" : "");
      } else lp.textContent = "";
    }
    var rng = $("#dataRange");
    if (rng) {
      var dates = pub.map(function (p) { try { return new Date(p.date); } catch (e) { return null; } }).filter(function (d3) { return d3 && !isNaN(d3); });
      if (dates.length) {
        var mn = new Date(Math.min.apply(null, dates)), mx2 = new Date(Math.max.apply(null, dates));
        var fmt = function (d4) { return d4.toLocaleDateString("ar", { day: "numeric", month: "numeric" }); };
        rng.textContent = "فترة المنشورات: " + fmt(mn) + " – " + fmt(mx2);
      } else rng.textContent = "";
    }

    var fs = $("#filterStatus");
    if (fs) {
      var vis = pub.filter(kindMatch).filter(platMatch).filter(titleMatch).filter(todayMatch).length;
      fs.textContent = anyFilter() ? "يظهر " + vis + " من " + pub.length + " منشورًا" : "";
    }

    var navCounts = { "sec-best": pub.filter(function (p) { return p.best; }).length, "sec-pub": pub.length, "sec-sch": sch.length, "sec-queue": q.length, "sec-fail": fail.length, "sec-err": (d.errors || []).length };
    $$(".dash-nav a").forEach(function (a) {
      var id = (a.getAttribute("href") || "").slice(1);
      if (!a.dataset.base) a.dataset.base = a.textContent;
      a.textContent = a.dataset.base + " " + (navCounts[id] != null ? navCounts[id] : 0);
    });

    var up = $("#updated");
    if (d.updated) {
      var label = d.updated, relTxt = "";
      try {
        var dt = new Date(d.updated);
        if (!isNaN(dt)) {
          label = dt.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
          var sec = Math.max(0, Math.round((Date.now() - dt.getTime()) / 1000));
          var rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
          relTxt = sec < 60 ? "الآن" : sec < 3600 ? rtf.format(-Math.round(sec / 60), "minute") : sec < 86400 ? rtf.format(-Math.round(sec / 3600), "hour") : rtf.format(-Math.round(sec / 86400), "day");
        }
      } catch (e) {}
      var stale = false;
      try { var dt2 = new Date(d.updated); stale = !isNaN(dt2) && (Date.now() - dt2.getTime()) > 48 * 3600 * 1000; } catch (e) {}
      up.textContent = "آخر تحديث للبيانات: " + label + (relTxt ? " (" + relTxt + ")" : "") + (stale ? " — قد تكون غير محدّثة" : "");
      up.classList.toggle("stale", stale);
    } else up.textContent = "";
    syncHash();
    if (location.hash.indexOf("#post-") === 0) {
      var target = document.getElementById(location.hash.slice(1));
      if (target) {
        target.classList.add("spotlight");
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(function () { target.classList.remove("spotlight"); }, 2600);
      }
    }
  }

  var topBtn = $("#topBtn");
  if (topBtn) {
    window.addEventListener("scroll", function () { topBtn.classList.toggle("show", window.scrollY > 600); }, { passive: true });
    topBtn.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
  }

  var lastRaw = "";
  try {
    var cached = localStorage.getItem("dashCache");
    if (cached) { lastRaw = cached; render(JSON.parse(cached)); }
  } catch (e) {}
  function load() {
    fetch("/data.json", { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      return r.text();
    }).then(function (raw) {
      if (raw === lastRaw) return;
      lastRaw = raw;
      try { localStorage.setItem("dashCache", raw); } catch (e) {}
      render(JSON.parse(raw));
    }).catch(function () {
      if (lastRaw) return;
      var up2 = $("#updated");
      up2.textContent = "تعذّر تحميل بيانات اللوحة (data.json). ";
      if (!$("#retryLoad")) {
        var rb2 = h("button", { type: "button", class: "btn ghost tool-btn", id: "retryLoad", text: "أعد المحاولة" });
        rb2.addEventListener("click", function () { rb2.remove(); up2.textContent = "جارٍ تحميل البيانات…"; load(); });
        up2.appendChild(rb2);
      }
      ["#best", "#published", "#scheduled", "#queue", "#failed", "#errors"].forEach(function (id) {
        var box = $(id);
        if (box && !box.children.length) box.appendChild(empty("البيانات غير متاحة", "تعذّر قراءة data.json حاليًا."));
      });
    });
  }
  var copyBtn = $("#copyBtn");
  if (copyBtn) copyBtn.addEventListener("click", function () {
    if (!lastData) return;
    var d = lastData;
    var lines = ["ملخص لوحة النشر — " + new Date().toLocaleDateString("ar", { dateStyle: "full" }), "بيانات أحمد نوتس محدثة: " + (d.updated || "غير معروف")];
    ORDER.forEach(function (k) {
      var p = plat(k), info = (d.platforms || {})[k] || {}, sInfo = st(info.status);
      lines.push(p.name + ": " + sInfo.t);
    });
    lines.push("منشور: " + (d.published || []).length + " • مجدول: " + (d.scheduled || []).length + " • في الانتظار: " + (d.queue || []).length + " • فاشل: " + (d.failed || []).length);
    var txt = lines.join("\n");
    function done(okMsg) {
      var old = copyBtn.textContent;
      copyBtn.textContent = okMsg;
      setTimeout(function () { copyBtn.textContent = old; }, 2000);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { done("نُسخ ✓"); }, function () { done("تعذّر النسخ"); });
    } else done("تعذّر النسخ");
  });

  function tick() {
    var el = $("#lastCheck");
    if (el) el.textContent = "آخر فحص تلقائي: " + new Date().toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" }) + " • اضغط R للتحديث";
  }
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) return;
    if (e.key === "r" || e.key === "R" || e.key === "ق") loadTick();
    if (e.key === "/") {
      var sb2 = $("#dashSearch");
      if (sb2) { e.preventDefault(); sb2.focus(); }
    }
  });

  var searchBox = $("#dashSearch");
  if (searchBox) {
    searchBox.addEventListener("input", function () {
      searchTerm = searchBox.value.trim().toLowerCase();
      if (lastData) render(lastData);
    });
  }

  var csvBtn = $("#exportCsv");
  if (csvBtn) {
    csvBtn.addEventListener("click", function () {
      if (!lastData) return;
      var rows = [["id", "title", "date", "kind", "youtube", "instagram", "tiktok", "facebook", "x"]];
      ["published", "scheduled", "queue", "failed"].forEach(function (lst) {
        (lastData[lst] || []).forEach(function (p) {
          rows.push([p.id || "", p.title || "", p.date || "", p.kind || ""].concat(ORDER.map(function (k) { return (p.links && p.links[k]) || ""; })));
        });
      });
      var csv = "\uFEFF" + rows.map(function (r) {
        return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(",");
      }).join("\n");
      var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      var u = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = u; a.download = "posts-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    });
  }
  var printBtn = $("#printBtn");
  if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
  [["#copyBtn", "نسخ ملخص نصي لحالة النشر"], ["#exportJson", "تنزيل بيانات اللوحة JSON"], ["#exportCsv", "تنزيل جدول المنشورات CSV"], ["#copyView", "نسخ رابط العرض الحالي مع الفلاتر"], ["#printBtn", "طباعة اللوحة"]].forEach(function (pr) {
    var b = $(pr[0]); if (b) b.setAttribute("title", pr[1]);
  });

  var copyView = $("#copyView");
  if (copyView) {
    copyView.addEventListener("click", function () {
      function done(t) { copyView.textContent = t; setTimeout(function () { copyView.textContent = "نسخ رابط العرض"; }, 1600); }
      if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () { done("نُسخ ✓"); }, function () { done("تعذّر النسخ"); });
      else done("تعذّر النسخ");
    });
  }

  var exportBtn = $("#exportJson");
  if (exportBtn) {
    exportBtn.addEventListener("click", function () {
      if (!lastRaw) return;
      var blob = new Blob([lastRaw], { type: "application/json" });
      var u = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = u; a.download = "data-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    });
  }

  /* تحديث الأوقات النسبية كل دقيقة (يتوقف أثناء الكتابة) */
  setInterval(function () {
    if (!lastData) return;
    if (/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) return;
    render(lastData);
  }, 60000);

  var resetBtn = $("#resetFilters");
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      activeKind = ""; activePlat = ""; searchTerm = ""; todayOnly = false; sortNewest = true;
      var sb = $("#dashSearch"); if (sb) sb.value = "";
      var st = $("#sortToggle"); if (st) st.textContent = "الترتيب: الأحدث";
      var td = $("#todayToggle"); if (td) td.setAttribute("aria-pressed", "false");
      if (lastData) render(lastData);
    });
  }
  var sortBtn = $("#sortToggle");
  if (sortBtn) {
    sortBtn.addEventListener("click", function () {
      sortNewest = !sortNewest;
      sortBtn.textContent = sortNewest ? "الترتيب: الأحدث" : "الترتيب: الأقدم";
      sortBtn.setAttribute("aria-pressed", sortNewest ? "false" : "true");
      if (lastData) render(lastData);
    });
  }
  var todayBtn = $("#todayToggle");
  if (todayBtn) {
    todayBtn.addEventListener("click", function () {
      todayOnly = !todayOnly;
      todayBtn.setAttribute("aria-pressed", todayOnly ? "true" : "false");
      if (lastData) render(lastData);
    });
  }
  /* طيّ الأقسام مع حفظ الحالة */
  var collapsed = {};
  try { collapsed = JSON.parse(localStorage.getItem("dashCollapsed") || "{}"); } catch (e) {}
  $$(".dash-sec").forEach(function (sec) {
    var hd = sec.querySelector("h2");
    var body = sec.querySelector(".posts");
    if (!hd || !body) return;
    var btn = h("button", { type: "button", class: "collapse-btn", "aria-expanded": collapsed[sec.id] ? "false" : "true", text: collapsed[sec.id] ? "+" : "−", "aria-label": "طيّ أو فتح قسم " + hd.textContent });
    btn.addEventListener("click", function () {
      var nowCollapsed = !sec.classList.toggle("collapsed");
      btn.textContent = nowCollapsed ? "−" : "+";
      btn.setAttribute("aria-expanded", String(nowCollapsed));
      collapsed[sec.id] = !nowCollapsed;
      try { localStorage.setItem("dashCollapsed", JSON.stringify(collapsed)); } catch (e) {}
    });
    if (collapsed[sec.id]) sec.classList.add("collapsed");
    hd.appendChild(btn);
  });

  /* كثافة العرض */
  var densBtn = $("#densityToggle");
  function applyDensity(compact) {
    document.body.classList.toggle("compact", compact);
    if (densBtn) { densBtn.textContent = compact ? "عرض مريح" : "عرض مضغوط"; densBtn.setAttribute("aria-pressed", compact ? "true" : "false"); }
  }
  if (densBtn) {
    var savedDens = false;
    try { savedDens = localStorage.getItem("dashDensity") === "compact"; } catch (e) {}
    applyDensity(savedDens);
    densBtn.addEventListener("click", function () {
      var compact = !document.body.classList.contains("compact");
      applyDensity(compact);
      try { localStorage.setItem("dashDensity", compact ? "compact" : "roomy"); } catch (e) {}
    });
  }

  var sb3 = $("#dashSearch"); if (sb3) sb3.setAttribute("aria-keyshortcuts", "/");

  var refBtn = $("#refreshBtn");
  if (refBtn) refBtn.addEventListener("click", loadTick);

  /* تنقل بلوحة المفاتيح بين البطاقات (j/k) */
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) return;
    if (e.key !== "j" && e.key !== "k" && e.key !== "م" && e.key !== "ل") return;
    var cards = $$(".post");
    if (!cards.length) return;
    var cur = cards.indexOf(document.activeElement);
    var next = e.key === "j" || e.key === "م" ? (cur < 0 ? 0 : Math.min(cards.length - 1, cur + 1)) : (cur < 0 ? cards.length - 1 : Math.max(0, cur - 1));
    cards[next].setAttribute("tabindex", "-1");
    cards[next].focus();
  });

  readHash();

  /* تنشيط رابط القسم الحالي في شريط التنقل */
  (function () {
    var links = $$(".dash-nav a");
    if (!links.length) return;
    var ticking = false;
    function spy() {
      ticking = false;
      var cur = null;
      links.forEach(function (a) {
        var sec = document.getElementById((a.getAttribute("href") || "").slice(1));
        if (sec && sec.getBoundingClientRect().top < 120) cur = a;
        a.removeAttribute("aria-current");
      });
      if (cur) cur.setAttribute("aria-current", "true");
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(spy); }
    }, { passive: true });
    spy();
  })();
  function loadTick() { load(); tick(); }
  loadTick();
  setInterval(loadTick, 300000);
})();
