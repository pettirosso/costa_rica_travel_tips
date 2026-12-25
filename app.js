/* Costa Rica Travel Tips – app logic. Data: data/places.yaml */
(() => {
"use strict";

// Approximate home point (Barrio Escalante) – deliberately not the exact building.
const HOME = { lat: 9.9345, lng: -84.0615 };
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const CATS = [["explore", "🌿"], ["food", "🍽"], ["cafe", "☕"], ["nightlife", "🍹"], ["shopping", "🛍"], ["tours", "🧭"]];
const LANDS = ["beach", "volcano", "mountains", "waterfall", "forest", "lake_river", "park", "city"];
const ACTS = ["hiking", "swimming", "wildlife", "hot_springs", "boat", "snorkel_surf", "culture", "play"];
const DIST_ORDER = ["walk", "city", "daytrip", "country"];
const KIDS_RANK = { great: 0, good: 1, limited: 2, no: 3 };
const EFFORT_RANK = { easy: 0, moderate: 1, hard: 2 };

let PLACES = [];
let lang = "de";
const S = defaultState();
let map = null, mapLayer = null, dtMap = null;

function defaultState() {
  return {
    view: "start", start: "home", startPt: { ...HOME }, startLabel: "", dist: "city",
    cats: [], kids: true, land: [], act: [], effort: [], bFood: [], bEntry: [],
    day: "", rain: false, tips: false, sort: "dist", mode: "list", showBars: false,
    dt: { day: todayKey(), time: "full90", focus: "any", effort: "moderate", start: "9" }
  };
}
function todayKey() { return DAYS[(new Date().getDay() + 6) % 7]; }

// ---------- helpers ----------
const $ = s => document.querySelector(s);
const t = k => (I18N[lang][k] !== undefined ? I18N[lang][k] : (I18N.de[k] !== undefined ? I18N.de[k] : k));
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function haversine(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Rough drive minutes from straight-line km (road factor + speeds for Costa Rica)
function driveMin(km) {
  const road = km * 1.4;
  let m = 0, rest = road;
  const seg = (len, kmh) => { const d = Math.min(rest, len); m += d / kmh * 60; rest -= d; };
  seg(12, 22); seg(50, 40); seg(1e9, 50);
  return Math.max(5, Math.round(m / 5) * 5);
}
function fmtMin(m) {
  if (m < 60) return m + " " + t("min");
  const h = Math.round(m / 30) / 2;
  return (lang === "de" ? String(h).replace(".", ",") : h) + " " + t("h");
}
function dayIdx(k) { return DAYS.indexOf(k); }
// "1.5 hrs", "40–45 min", "3 hrs to La Pavona + 1 hr by boat" -> minutes (first number range, upper bound)
function parseDrive(s) {
  if (!s) return null;
  const m = s.match(/^([\d.]+)(?:–([\d.]+))?\s*(hrs?|min)/);
  if (!m) return null;
  const v = parseFloat(m[2] || m[1]);
  return Math.round(m[3].startsWith("h") ? v * 60 : v);
}
// minutes between start point and place (uses Vanessa's checked times when starting at home)
function legMin(from, p) {
  if (S.start === "home" && from === HOME) {
    if (p.from_home === "walk" && p.walk_time) return 15;
    const v = parseDrive(p.drive_time); if (v) return v;
  }
  return driveMin(haversine(from, p));
}

// ---------- distance from start ----------
function placeDist(p) {
  if (p.lat == null) return { tier: null, km: null, label: "" };
  if (S.start === "home") {
    const km = haversine(HOME, p);
    const label = p.walk_time ? "🚶 " + p.walk_time + (p.drive_time && p.from_home !== "walk" ? " · 🚗 " + p.drive_time : "") :
      p.drive_time ? "🚗 " + p.drive_time : "";
    return { tier: p.from_home || tierFor(km), km, label: trTime(label), exact: true };
  }
  const km = haversine(S.startPt, p);
  const tier = tierFor(km);
  const label = tier === "walk" ? "🚶 " + t("approx") + Math.max(5, Math.round(km * 1.3 / 4.5 * 60 / 5) * 5) + " " + t("min") : "🚗 " + t("approx") + fmtMin(driveMin(km));
  return { tier, km, label };
}
function tierFor(km) {
  if (km <= 1.2) return "walk";
  const m = driveMin(km);
  if (m <= 45) return "city";
  if (m <= 150) return "daytrip";
  return "country";
}
function trTime(s) {
  if (lang === "en" || !s) return s;
  return s.replace(/(\d)\.(\d)/g, "$1,$2").replace(/\bhrs?\b/g, "Std.").replace(/ to /g, " bis ").replace(/by boat/g, "Boot").replace(/incl\. ferry/g, "inkl. Fähre").replace(/\+ boat/g, "+ Boot").replace(/\bmin\b/g, "Min.");
}

// ---------- filtering ----------
function isExploreLike(p) { return p.categories.includes("explore") || p.categories.includes("tours"); }
function passes(p, opt = {}) {
  const cats = S.cats.length ? S.cats : CATS.map(c => c[0]);
  if (!p.categories.some(c => cats.includes(c))) return false;
  if (S.kids && p.kids === "no" && !(S.showBars && p.categories.includes("nightlife"))) return false;
  const d = placeDist(p);
  if (d.tier && DIST_ORDER.indexOf(d.tier) > DIST_ORDER.indexOf(S.dist)) return false;
  if (isExploreLike(p)) {
    if (S.land.length && !p.landscape.some(l => S.land.includes(l))) return false;
    if (S.act.length && !p.activities.some(a => S.act.includes(a))) return false;
    if (S.effort.length && p.effort && !S.effort.includes(p.effort)) return false;
  }
  if (p.price && p.price.level != null) {
    if (p.price.type === "food" && S.bFood.length && !S.bFood.includes(p.price.level)) return false;
    if (p.price.type === "entry" && S.bEntry.length && !S.bEntry.includes(p.price.level)) return false;
  }
  if (S.day && p.closed.includes(S.day) && !p.closed_unsure) return false;
  if (S.rain && p.indoor !== "yes" && p.indoor !== "partly") return false;
  if (S.tips && !p.tip) return false;
  return true;
}
function results() {
  const r = PLACES.filter(p => passes(p)).map(p => ({ p, d: placeDist(p) }));
  const dist = x => x.d.km == null ? 9999 : x.d.km;
  if (S.sort === "kids") r.sort((a, b) => KIDS_RANK[a.p.kids] - KIDS_RANK[b.p.kids] || dist(a) - dist(b));
  else if (S.sort === "tips") r.sort((a, b) => (b.p.tip - a.p.tip) || dist(a) - dist(b));
  else r.sort((a, b) => dist(a) - dist(b));
  return r;
}

// ---------- texts ----------
function txt(p, k) { return (p.de && p.de[k] && lang === "de") ? p.de[k] : (p.en ? p.en[k] : ""); }
function priceLabel(p) {
  if (!p.price) return "";
  if (p.price.level == null) return t("p_varies");
  return (p.price.type === "food" ? t("p_food") : t("p_entry"))[p.price.level];
}
function closedLabel(p) {
  if (!p.closed.length) return "";
  const names = p.closed.map(d => t("days")[dayIdx(d)]);
  return t("closed_on") + compactDays(names, p.closed) + (p.closed_unsure ? t("closed_unsure") : "");
}
function compactDays(names, keys) {
  const idx = keys.map(dayIdx).sort((a, b) => a - b);
  const consecutive = idx.length >= 3 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  return consecutive ? t("days")[idx[0]] + "–" + t("days")[idx[idx.length - 1]] : names.join(", ");
}
function catIcon(p) { return p.categories.map(c => (CATS.find(x => x[0] === c) || [, ""])[1]).join(" "); }

// ---------- rendering: start ----------
function opt(group, val, label, desc, active) {
  return `<button class="opt${active ? " on" : ""}" data-group="${group}" data-val="${val}"><b>${label}</b>${desc ? `<small>${desc}</small>` : ""}</button>`;
}
function renderStart() {
  $("#start-opts").innerHTML = [["home", "start_home"], ["addr", "start_addr"], ["gps", "start_gps"]]
    .map(([v, k]) => opt("start", v, t(k), t(k + "_d"), S.start === v)).join("");
  $("#dist-opts").innerHTML = DIST_ORDER.map(v => opt("dist", v, t("d_" + v), t("d_" + v + "_d"), S.dist === v)).join("");
  $("#cat-tiles").innerHTML = CATS.map(([c, ic]) => `<button class="tile${S.cats.includes(c) ? " on" : ""}" data-cat="${c}"><span class="ic">${ic}</span><b>${t("c_" + c)}</b><small>${t("c_" + c + "_d")}</small></button>`).join("");
  let sub = "";
  if (S.cats.includes("explore") || S.cats.includes("tours")) {
    sub += `<div class="fg"><h4>${t("f_land")}</h4>${chips("land", LANDS, v => t("l_" + v), S.land)}</div>`;
    sub += `<div class="fg"><h4>${t("f_act")}</h4>${chips("act", ACTS, v => t("a_" + v), S.act)}</div>`;
  }
  if (S.cats.includes("explore") || S.cats.includes("tours"))
    sub += `<div class="fg"><h4>${t("f_effort")}</h4>${chips("effort", ["easy", "moderate", "hard"], v => t("e_" + v), S.effort)}</div>`;
  if (["explore", "tours", "shopping"].some(c => S.cats.includes(c)))
    sub += `<div class="fg"><h4>${t("f_budget_entry")}</h4>${chips("bEntry", [0, 1, 2, 3], v => t("p_entry")[v], S.bEntry)}</div>`;
  if (["food", "cafe", "nightlife"].some(c => S.cats.includes(c)))
    sub += `<div class="fg"><h4>${t("f_budget_food")}</h4>${chips("bFood", [1, 2, 3, 4], v => t("p_food")[v], S.bFood)}</div>`;
  $("#cat-sub").innerHTML = sub ? `<p class="hint sub-hint">${t("sub_hint")}</p>` + sub : "";
  $("#cat-sub").hidden = !sub;
  $("#extra-opts").innerHTML = `<div class="fg"><h4>${t("f_day")}</h4>${chips("day", ["", ...DAYS], v => v ? t("days")[dayIdx(v)] : t("f_anyday"), [S.day])}</div>
    <div class="fg row"><label class="tog"><input type="checkbox" data-tog="rain" ${S.rain ? "checked" : ""}> ${t("f_rain")}</label>
    <label class="tog"><input type="checkbox" data-tog="tips" ${S.tips ? "checked" : ""}> ${t("f_tips")}</label></div>`;
  $("#kids-opts").innerHTML = opt("kids", "1", t("k_kids"), t("k_kids_d"), S.kids) + opt("kids", "0", t("k_adults"), t("k_adults_d"), !S.kids);
  $("#addr-box").hidden = S.start !== "addr";
  $("#addr-input").placeholder = t("addr_ph");
}

// ---------- rendering: filters + list ----------
function chips(group, vals, labelFn, sel) {
  return `<div class="chips">${vals.map(v => `<button class="chip${sel.includes(v) ? " on" : ""}" data-f="${group}" data-v="${v}">${labelFn(v)}</button>`).join("")}</div>`;
}
function renderFilters() {
  const hasExplore = !S.cats.length || S.cats.includes("explore") || S.cats.includes("tours");
  const hasFood = !S.cats.length || ["food", "cafe", "nightlife"].some(c => S.cats.includes(c));
  const hasEntry = !S.cats.length || ["explore", "tours", "shopping"].some(c => S.cats.includes(c));
  let h = `<div class="fg"><h4>${t("f_cats")}</h4>${chips("cats", CATS.map(c => c[0]), c => (CATS.find(x => x[0] === c)[1]) + " " + t("c_" + c), S.cats)}</div>`;
  h += `<div class="fg"><h4>${t("q1b")}</h4>${chips("dist", DIST_ORDER, v => t("d_" + v), [S.dist])}</div>`;
  if (hasExplore) {
    h += `<div class="fg"><h4>${t("f_land")}</h4>${chips("land", LANDS, v => t("l_" + v), S.land)}</div>`;
    h += `<div class="fg"><h4>${t("f_act")}</h4>${chips("act", ACTS, v => t("a_" + v), S.act)}</div>`;
    h += `<div class="fg"><h4>${t("f_effort")}</h4>${chips("effort", ["easy", "moderate", "hard"], v => t("e_" + v), S.effort)}</div>`;
  }
  if (hasFood) h += `<div class="fg"><h4>${t("f_budget_food")}</h4>${chips("bFood", [1, 2, 3, 4], v => t("p_food")[v], S.bFood)}</div>`;
  if (hasEntry) h += `<div class="fg"><h4>${t("f_budget_entry")}</h4>${chips("bEntry", [0, 1, 2, 3], v => t("p_entry")[v], S.bEntry)}</div>`;
  h += `<div class="fg"><h4>${t("f_day")}</h4>${chips("day", ["", ...DAYS], v => v ? t("days")[dayIdx(v)] : t("f_anyday"), [S.day])}</div>`;
  h += `<div class="fg row">
    <label class="tog"><input type="checkbox" data-tog="rain" ${S.rain ? "checked" : ""}> ${t("f_rain")}</label>
    <label class="tog"><input type="checkbox" data-tog="tips" ${S.tips ? "checked" : ""}> ${t("f_tips")}</label>
    <label class="tog"><input type="checkbox" data-tog="kids" ${S.kids ? "checked" : ""}> ${t("k_kids")}</label></div>`;
  h += `<div class="fg row"><span>${t("f_sort")}:</span> ${chips("sort", ["dist", "kids", "tips"], v => t("s_" + v), [S.sort])}
    <button class="link" id="f-reset">${t("f_reset")}</button></div>`;
  $("#filter-body").innerHTML = h;
}
function card(p, d) {
  const desc = txt(p, "text"), pr = txt(p, "price"), kd = txt(p, "kids");
  return `<article class="card${p.tip ? " tip" : ""}" data-id="${p.id}">
    <div class="ch">
      <span class="cic">${catIcon(p)}</span>
      <a class="nm" href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.name)}</a>
      ${p.tip ? `<span class="badge tipb" title="${t("tip_badge")}">🤞 ${t("tip_badge")}</span>` : ""}
    </div>
    <div class="meta">
      ${d.label ? `<span>${esc(d.label)}</span>` : ""}
      ${priceLabel(p) ? `<span>💶 ${esc(priceLabel(p))}</span>` : ""}
      <span class="k k-${p.kids}">👶 ${t("kids_" + p.kids)}</span>
      ${p.effort && isExploreLike(p) ? `<span>⛰ ${t("e_" + p.effort)}</span>` : ""}
    </div>
    ${desc ? `<p>${esc(desc)}</p>` : ""}
    ${pr ? `<p class="sub">💶 ${esc(pr)}</p>` : ""}
    ${kd ? `<p class="sub">👶 ${esc(kd)}</p>` : ""}
    ${closedLabel(p) ? `<p class="closed${S.day && p.closed.includes(S.day) ? " warn" : ""}">⛔ ${esc(closedLabel(p))}</p>` : ""}
  </article>`;
}
function renderResults() {
  renderFilters();
  const r = results();
  $("#count").textContent = t("count")(r.length);
  let notice = "";
  if (S.kids && S.cats.includes("nightlife") && !S.showBars)
    notice += `<div class="note">${t("kids_nightlife")} <button class="btn small" id="show-bars">${t("kids_nightlife_btn")}</button></div>`;
  if (["food", "cafe", "nightlife"].some(c => S.cats.includes(c)) || !S.cats.length)
    notice += `<div class="note soft">ℹ️ ${t("maps_hint")}</div>`;
  if (lang === "de" && r.some(x => !(x.p.de && x.p.de.text))) notice += `<div class="note soft">🇬🇧 ${t("en_only")}</div>`;
  $("#notice").innerHTML = notice;
  $("#list").innerHTML = r.length ? r.map(x => card(x.p, x.d)).join("") : `<p class="empty">${t("none")}</p>`;
  document.querySelectorAll("#mode-seg button").forEach(b => b.classList.toggle("on", b.dataset.mode === S.mode));
  $("#list").hidden = S.mode !== "list";
  $("#map").hidden = S.mode !== "map";
  if (S.mode === "map") drawMap(r);
}

// ---------- map ----------
function baseMap(el) {
  const m = L.map(el, { scrollWheelZoom: true });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(m);
  return m;
}
function pin(color, label) {
  return L.divIcon({ className: "pin", html: `<span style="background:${color}">${label || ""}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
}
const CAT_COLOR = { explore: "#1E7268", food: "#C0582F", cafe: "#8A5A2B", nightlife: "#6B3FA0", shopping: "#B8860B", tours: "#2F6DB5" };
function drawMap(r) {
  if (!map) { map = baseMap("map"); }
  setTimeout(() => map.invalidateSize(), 50);
  if (mapLayer) mapLayer.remove();
  mapLayer = L.layerGroup().addTo(map);
  const pts = [];
  const sp = S.start === "home" ? HOME : S.startPt;
  L.marker([sp.lat, sp.lng], { icon: pin("#222", "★") }).addTo(mapLayer).bindPopup(S.start === "home" ? "Barrio Escalante" : esc(S.startLabel || "Start"));
  pts.push([sp.lat, sp.lng]);
  r.forEach(({ p, d }) => {
    if (p.lat == null) return;
    const m = L.marker([p.lat, p.lng], { icon: pin(CAT_COLOR[p.categories[0]] || "#1E7268", p.tip ? "🤞" : "") }).addTo(mapLayer);
    m.bindPopup(`<b>${esc(p.name)}</b><br>${esc(d.label)}<br><a href="${esc(p.link)}" target="_blank" rel="noopener">${t("open_maps")}</a>`);
    pts.push([p.lat, p.lng]);
  });
  if (pts.length > 1) map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); else map.setView(pts[0], 13);
}

// ---------- day trip ----------
const FOCUS = {
  wildlife: p => p.activities.includes("wildlife"),
  volcano: p => p.landscape.includes("volcano") || p.landscape.includes("mountains"),
  water: p => p.landscape.includes("waterfall") || p.activities.includes("swimming") || p.landscape.includes("beach"),
  culture: p => p.activities.includes("culture"),
  any: () => true
};
const TIME_LIMIT = { half: 30, full90: 90, full150: 150 };
function renderDtForm() {
  const d = S.dt;
  const row = (title, group, vals) => `<div class="q"><h3>${title}</h3><div class="opts">${vals.map(([v, l]) => opt(group, v, l, "", d[group.slice(3)] === v)).join("")}</div></div>`;
  let h = row(t("dt_day"), "dt_day", DAYS.map((k, i) => [k, t("days_long")[i]]));
  h += `<div class="q"><h3>${t("dt_who")}</h3><div class="opts">${opt("kids", "1", t("k_kids"), "", S.kids)}${opt("kids", "0", t("k_adults"), "", !S.kids)}</div></div>`;
  h += row(t("dt_time"), "dt_time", [["half", t("dt_half")], ["full90", t("dt_full90")], ["full150", t("dt_full150")]]);
  h += row(t("dt_focus"), "dt_focus", ["wildlife", "volcano", "water", "culture", "any"].map(v => [v, t("fo_" + v)]));
  h += row(t("dt_effort"), "dt_effort", ["easy", "moderate", "hard"].map(v => [v, t("e_" + v)]));
  h += row(t("dt_start"), "dt_start", [["7", t("st_early")], ["9", t("st_normal")], ["11", t("st_late")]]);
  $("#dt-form").innerHTML = h;
}
function openOn(p, day) { return !p.closed.includes(day) || p.closed_unsure; }
function pickWeighted(arr) {
  if (!arr.length) return null;
  const w = arr.map(p => p.tip ? 2 : 1), sum = w.reduce((a, b) => a + b, 0);
  let x = Math.random() * sum;
  for (let i = 0; i < arr.length; i++) { x -= w[i]; if (x <= 0) return arr[i]; }
  return arr[arr.length - 1];
}
function planDay() {
  const d = S.dt, sp = S.start === "home" ? HOME : S.startPt;
  const limit = TIME_LIMIT[d.time];
  const kidsOk = p => !S.kids || p.kids === "great" || p.kids === "good";
  const effOk = p => !p.effort || EFFORT_RANK[p.effort] <= EFFORT_RANK[d.effort];
  const explore = PLACES.filter(p => p.categories.includes("explore") && p.lat != null && openOn(p, d.day) && kidsOk(p) && effOk(p));
  const anchors = explore.filter(p => {
    const m = legMin(sp, p);
    const minM = { half: 0, full90: 20, full150: 45 }[d.time];
    return m <= limit && m >= minM && FOCUS[d.focus](p) && p.visit_hours >= (d.time === "half" ? 1 : 1.5);
  });
  const a = pickWeighted(anchors);
  if (!a) return null;
  const near = (p, km) => haversine(a, p) <= km;
  const lunchR = Math.max(2.5, Math.min(15, haversine(sp, a) * 0.4));
  const lunchC = PLACES.filter(p => p.categories.includes("food") && p.lat != null && p !== a && openOn(p, d.day) && kidsOk(p) && near(p, lunchR) && p.kids !== "no");
  lunchC.sort((x, y) => haversine(a, x) - haversine(a, y));
  const lunch = pickWeighted(lunchC.slice(0, 4));
  const radius = d.time === "half" ? 4 : Math.max(6, Math.min(20, haversine(sp, a) * 0.5));
  const secondC = explore.filter(p => p !== a && near(p, radius) && p.visit_hours <= 2.5);
  let second = d.time === "half" ? null : pickWeighted(secondC);
  // timeline
  const steps = []; let clock = parseInt(d.start, 10) * 60;
  const add = (kind, p, dur, from) => {
    if (from) { const m = driveMin(haversine(from, p)); steps.push({ kind: "drive", min: m, at: clock }); clock += m; }
    steps.push({ kind, p, at: clock, dur }); clock += dur;
  };
  steps.push({ kind: "depart", at: clock });
  const firstLeg = S.start === "home" && a.from_home === "walk" ? null : sp;
  if (!firstLeg) { steps.push({ kind: "drive", min: 15, at: clock, walk: true }); clock += 15; steps.push({ kind: "visit", p: a, at: clock, dur: a.visit_hours * 60 }); clock += a.visit_hours * 60; }
  else { const m = legMin(sp, a); steps.push({ kind: "drive", min: m, at: clock }); clock += m; steps.push({ kind: "visit", p: a, at: clock, dur: a.visit_hours * 60 }); clock += a.visit_hours * 60; }
  let last = a;
  if (lunch) { add("lunch", lunch, 60, last); last = lunch; } else { steps.push({ kind: "lunch_site", at: clock, dur: 60 }); clock += 60; }
  if (second) {
    const from = last, dur = Math.min(second.visit_hours, 2) * 60;
    const end = clock + driveMin(haversine(from, second)) + dur + legMin(sp, second);
    if (end <= 18 * 60) { add("visit", second, dur, from); last = second; } else second = null;
  }
  const back = legMin(sp, last);
  steps.push({ kind: "drive", min: back, at: clock, walk: S.start === "home" && last.from_home === "walk" }); clock += back;
  steps.push({ kind: "home", at: clock });
  return { a, lunch, second, steps, warn: FOCUS.volcano(a) && a.landscape.includes("volcano") && d.start !== "7" };
}
function hhmm(m) { const h = Math.floor(m / 60) % 24, mm = Math.round(m % 60 / 5) * 5 % 60; return lang === "de" ? `${h}:${String(mm).padStart(2, "0")} Uhr` : `${(h % 12) || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; }
function renderPlan() {
  const plan = planDay();
  if (!plan) { $("#dt-result").innerHTML = `<p class="empty">${t("dt_none")}</p>`; return; }
  let h = `<div class="plan">`;
  if (plan.warn) h += `<div class="note">🌋 ${t("dt_volcano_warn")}</div>`;
  h += `<ol class="timeline">`;
  plan.steps.forEach(s => {
    if (s.kind === "depart") h += `<li class="tl-s"><time>${hhmm(s.at)}</time> 🚩 ${t("dt_depart")}</li>`;
    else if (s.kind === "drive") h += `<li class="tl-d">${s.walk ? "🚶" : "🚗"} ${t("approx")}${fmtMin(s.min)}</li>`;
    else if (s.kind === "home") h += `<li class="tl-s"><time>${hhmm(s.at)}</time> 🏁 ${t("dt_home")}</li>`;
    else if (s.kind === "lunch_site") h += `<li class="tl-v"><time>${hhmm(s.at)}</time> 🍽 ${t("dt_lunch")}<p class="sub">${t("dt_lunch_site")}</p></li>`;
    else h += `<li class="tl-v"><time>${hhmm(s.at)}</time> ${s.kind === "lunch" ? "🍽 " + t("dt_lunch") + ": " : ""}<a href="${esc(s.p.link)}" target="_blank" rel="noopener"><b>${esc(s.p.name)}</b></a>${s.p.tip ? " 🤞" : ""}
      <p class="sub">${esc(txt(s.p, "text"))}</p>${closedLabel(s.p) ? `<p class="closed">⛔ ${esc(closedLabel(s.p))}</p>` : ""}</li>`;
  });
  h += `</ol><p class="hint">${t("dt_note")}</p><button class="btn" id="dt-shuffle">${t("dt_shuffle")}</button><div id="dt-map" class="map small"></div></div>`;
  $("#dt-result").innerHTML = h;
  if (dtMap) { dtMap.remove(); dtMap = null; }
  dtMap = baseMap("dt-map");
  const sp = S.start === "home" ? HOME : S.startPt;
  const stops = [plan.a, plan.lunch, plan.second].filter(Boolean);
  const line = [[sp.lat, sp.lng], ...stops.map(p => [p.lat, p.lng]), [sp.lat, sp.lng]];
  L.marker([sp.lat, sp.lng], { icon: pin("#222", "★") }).addTo(dtMap);
  stops.forEach((p, i) => L.marker([p.lat, p.lng], { icon: pin(CAT_COLOR[p.categories[0]], String(i + 1)) }).addTo(dtMap).bindPopup(esc(p.name)));
  L.polyline(line, { color: "#1E7268", weight: 3, dashArray: "6 6" }).addTo(dtMap);
  dtMap.fitBounds(line, { padding: [30, 30] });
}

// ---------- practical ----------
function renderPractical() {
  const P = PRACTICAL[lang];
  $("#practical").innerHTML = `<h1>${t("nav_practical")}</h1><h2>${P.h1}</h2><ul>${P.l1.map(x => `<li>${esc(x)}</li>`).join("")}</ul><h2>${P.h2}</h2><ul>${P.l2.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
}

// ---------- routing / state in URL ----------
function show(view) {
  S.view = view;
  document.querySelectorAll(".view").forEach(v => v.hidden = v.id !== "view-" + view);
  if (view === "start") renderStart();
  if (view === "results") renderResults();
  if (view === "daytrip") { renderDtForm(); $("#dt-result").innerHTML = ""; }
  if (view === "practical") renderPractical();
  saveHash(); window.scrollTo(0, 0);
}
function saveHash() {
  const q = new URLSearchParams();
  q.set("v", S.view); q.set("l", lang); q.set("d", S.dist); q.set("k", S.kids ? 1 : 0);
  if (S.cats.length) q.set("c", S.cats.join(","));
  ["land", "act", "effort"].forEach(k => S[k].length && q.set(k, S[k].join(",")));
  if (S.bFood.length) q.set("bf", S.bFood.join(",")); if (S.bEntry.length) q.set("be", S.bEntry.join(","));
  if (S.day) q.set("day", S.day); if (S.rain) q.set("rain", 1); if (S.tips) q.set("tips", 1);
  if (S.start !== "home") { q.set("s", `${S.startPt.lat.toFixed(4)},${S.startPt.lng.toFixed(4)}`); }
  history.replaceState(null, "", "#" + q.toString());
}
function loadHash() {
  const q = new URLSearchParams(location.hash.slice(1));
  if (q.get("l")) lang = q.get("l") === "en" ? "en" : "de";
  else if (!navigator.language.toLowerCase().startsWith("de")) lang = "en";
  if (q.get("d") && DIST_ORDER.includes(q.get("d"))) S.dist = q.get("d");
  if (q.get("k")) S.kids = q.get("k") === "1";
  if (q.get("c")) S.cats = q.get("c").split(",").filter(c => CATS.some(x => x[0] === c));
  ["land", "act", "effort"].forEach(k => q.get(k) && (S[k] = q.get(k).split(",")));
  if (q.get("bf")) S.bFood = q.get("bf").split(",").map(Number); if (q.get("be")) S.bEntry = q.get("be").split(",").map(Number);
  if (q.get("day")) S.day = q.get("day"); S.rain = q.get("rain") === "1"; S.tips = q.get("tips") === "1";
  if (q.get("s")) { const [la, ln] = q.get("s").split(",").map(Number); if (!isNaN(la)) { S.start = "addr"; S.startPt = { lat: la, lng: ln }; } }
  return q.get("v") || "start";
}
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-t]").forEach(el => { const v = t(el.dataset.t); if (typeof v === "string") el.textContent = v; });
  document.querySelectorAll("[data-lang]").forEach(b => b.classList.toggle("on", b.dataset.lang === lang));
}

// ---------- start point ----------
// Rough bounding box of Costa Rica (incl. coasts)
function inCostaRica(p) { return p.lat >= 8.0 && p.lat <= 11.25 && p.lng >= -86.0 && p.lng <= -82.5; }
function useGps() {
  const st = $("#start-status");
  st.classList.remove("err");
  if (!navigator.geolocation) { st.textContent = t("gps_fail"); S.start = "home"; renderStart(); return; }
  st.textContent = t("gps_wait");
  navigator.geolocation.getCurrentPosition(pos => {
    const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    if (!inCostaRica(pt)) { st.textContent = t("gps_outside"); st.classList.add("err"); S.start = "home"; S.startPt = { ...HOME }; renderStart(); saveHash(); return; }
    st.classList.remove("err"); S.startPt = pt; S.startLabel = t("start_gps"); st.textContent = t("gps_ok"); saveHash();
  }, () => { st.textContent = t("gps_fail"); S.start = "home"; renderStart(); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
}
async function searchAddr() {
  const q = $("#addr-input").value.trim(); if (!q) return;
  const box = $("#addr-results"); box.innerHTML = "…";
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=cr&accept-language=" + lang + "&q=" + encodeURIComponent(q));
    const j = await r.json();
    if (!j.length) { box.innerHTML = `<p class="hint">${t("addr_none")}</p>`; return; }
    box.innerHTML = j.map((x, i) => `<button class="opt" data-addr="${i}"><small>${esc(x.display_name)}</small></button>`).join("");
    box.querySelectorAll("[data-addr]").forEach(b => b.onclick = () => {
      const x = j[+b.dataset.addr]; S.startPt = { lat: +x.lat, lng: +x.lon }; S.startLabel = x.display_name.split(",")[0];
      box.innerHTML = ""; $("#start-status").textContent = t("addr_ok") + S.startLabel; saveHash();
    });
  } catch (e) { box.innerHTML = `<p class="hint">${t("addr_none")}</p>`; }
}

// ---------- events ----------
function toggle(arr, v) { const i = arr.indexOf(v); i >= 0 ? arr.splice(i, 1) : arr.push(v); }
document.addEventListener("click", e => {
  const b = e.target.closest("button, a[data-go]"); if (!b) return;
  if (b.dataset.go) { e.preventDefault(); show(b.dataset.go); return; }
  if (b.dataset.lang) { lang = b.dataset.lang; applyLang(); show(S.view); return; }
  if (b.dataset.group) {
    const g = b.dataset.group, v = b.dataset.val;
    if (g === "start") { S.start = v; $("#start-status").textContent = ""; if (v === "home") S.startPt = { ...HOME }; if (v === "gps") useGps(); renderStart(); saveHash(); }
    else if (g === "dist") { S.dist = v; renderStart(); saveHash(); }
    else if (g === "kids") { S.kids = v === "1"; S.view === "daytrip" ? renderDtForm() : renderStart(); saveHash(); }
    else if (g.startsWith("dt_")) { S.dt[g.slice(3)] = v; renderDtForm(); }
    return;
  }
  if (b.dataset.cat) {
    toggle(S.cats, b.dataset.cat);
    if (!S.cats.includes("explore") && !S.cats.includes("tours")) { S.land = []; S.act = []; S.effort = []; }
    if (!["explore", "tours", "shopping"].some(c => S.cats.includes(c))) S.bEntry = [];
    if (!["food", "cafe", "nightlife"].some(c => S.cats.includes(c))) S.bFood = [];
    renderStart(); saveHash(); return;
  }
  if (b.dataset.f) {
    const f = b.dataset.f; let v = b.dataset.v;
    if (f === "bFood" || f === "bEntry") v = +v;
    if (f === "dist") S.dist = v; else if (f === "sort") S.sort = v; else if (f === "day") S.day = v; else toggle(S[f], v);
    S.view === "start" ? renderStart() : renderResults(); saveHash(); return;
  }
  if (b.dataset.mode) { S.mode = b.dataset.mode; renderResults(); return; }
  if (b.id === "go-results") { show("results"); return; }
  if (b.id === "addr-search") { searchAddr(); return; }
  if (b.id === "show-bars") { S.showBars = true; renderResults(); return; }
  if (b.id === "f-reset") { Object.assign(S, { land: [], act: [], effort: [], bFood: [], bEntry: [], day: "", rain: false, tips: false, showBars: false }); renderResults(); saveHash(); return; }
  if (b.id === "dt-go" || b.id === "dt-shuffle") { renderPlan(); if (b.id === "dt-go") $("#dt-result").scrollIntoView({ behavior: "smooth" }); return; }
});
document.addEventListener("change", e => {
  const tg = e.target.dataset.tog; if (!tg) return;
  S[tg] = e.target.checked; S.view === "start" ? renderStart() : renderResults(); saveHash();
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "addr-input") searchAddr(); });

// ---------- boot ----------
async function boot() {
  const view = loadHash(); applyLang();
  if (window.innerWidth > 800) $("#filters").open = true;
  $("#list").innerHTML = `<p>${t("loading")}</p>`;
  try {
    const res = await fetch("data/places.yaml", { cache: "no-cache" });
    PLACES = jsyaml.load(await res.text()).map(p => ({ landscape: [], activities: [], closed: [], categories: [], ...p, landscape: p.landscape || [], activities: p.activities || [], closed: p.closed || [], categories: p.categories || [] }));
  } catch (e) { document.body.insertAdjacentHTML("afterbegin", `<div class="note">Error loading data/places.yaml: ${esc(e.message)}</div>`); }
  show(view);
}
window.addEventListener("hashchange", () => { const v = loadHash(); applyLang(); show(v); });
boot();
})();
