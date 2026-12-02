// Dashboard window: every setting from the proposal in one place.
// This file only reads/writes settings. Blocking happens in background/,
// which rebuilds its rules whenever settings change in storage.

import { getSettings, saveSettings, getAttempts, getUsageToday } from "../shared/storage.js";
import { CATEGORIES, CATEGORY_LABELS, STORAGE_KEYS } from "../shared/constants.js";
import {
  $, h, normalizeDomain, describeTarget, isStrictActive, attemptsToday,
  formatDuration, formatTimeLeft, sendMessage, toast, countListDomains,
} from "./ui.js";
import { referCtgry } from "../shared/categories.js";

const SECTIONS = {
  overview: renderOverview,
  categories: renderCategories,
  sites: renderSites,
  schedules: renderSchedules,
  limits: renderLimits,
  strict: renderStrict,
  warning: renderWarning,
  data: renderData,
};

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const state = { settings: null, listCounts: {} };

// ---------- plumbing ----------

async function update(mutate, message) {
  const next = structuredClone(state.settings);
  mutate(next);
  try {
    await saveSettings(next); // your Strict Mode guard lives in saveSettings
    state.settings = next;
    if (message) toast(message);
  } catch (err) {
    toast(err.message || "That change isn't allowed right now");
  }
  render();
}

function strict() {
  return isStrictActive(state.settings);
}

function currentSection() {
  const key = location.hash.slice(1);
  return SECTIONS[key] ? key : "overview";
}

function pageHead(title, intro) {
  return h("div", { class: "page-head" }, h("h1", {}, title), intro && h("p", {}, intro));
}

function allTargets() {
  return [
    ...CATEGORIES,
    ...state.settings.customSites.map((s) => s.domain),
  ];
}

function renderSideStatus() {
  const el = $("#side-status");
  if (strict()) {
    el.textContent = `Strict Mode, ${formatTimeLeft(state.settings.strictMode.until)} left`;
    el.className = "pill strict";
  } else {
    el.textContent = "Strict Mode off";
    el.className = "pill";
  }
}

async function render() {
  const key = currentSection();
  document.querySelectorAll("#nav a").forEach((a) => {
    a.toggleAttribute("aria-current", a.getAttribute("href") === `#${key}`);
    if (a.hasAttribute("aria-current")) a.setAttribute("aria-current", "page");
  });
  renderSideStatus();
  const content = await SECTIONS[key]();
  $("#main").replaceChildren(...[content].flat());
}

// ---------- Overview ----------

async function renderOverview() {
  const [attempts, usage] = await Promise.all([getAttempts(), getUsageToday()]);
  const today = attemptsToday(attempts);

  const byCategory = {};
  for (const a of today) {
    const key = a.category === "custom" ? (a.domain || "Other sites") : a.category;
    byCategory[key] = (byCategory[key] || 0) + 1;
  }
  const ranked = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const max = ranked[0]?.[1] || 1;

  const lead = today.length
    ? `Most came from ${describeTarget(ranked[0][0]).toLowerCase()}.`
    : "No blocked sites opened yet today.";

  const totalSeconds = Object.values(usage).reduce((a, b) => a + b, 0);

  return [
    pageHead("Overview"),
    h("section", {},
      h("p", { class: "summary" },
        h("strong", {}, String(today.length)),
        `${today.length === 1 ? "attempt" : "attempts"} to open a blocked site today. ${lead}`,
      ),
    ),
    /*ranked.length > 0 && h("section", {},
      h("h2", {}, "By source"),
      h("div", { class: "rows bars" },
        ranked.map(([cat, n]) => h("div", { class: "row" },
          h("span", {}, describeTarget(cat)),
          h("div", { class: "meter" }, h("span", { style: `width:${(n / max) * 100}%` })),
          h("span", { class: "num" }, n),
        )),
      ),
    ), */
    h("section", {},
      h("h2", {}, "Time on tracked sites"),
      h("p", {}, formatDuration(totalSeconds), h("span", { class: "muted" }, " today")),
    ),
  ];
}

// ---------- Categories ----------

async function renderCategories() {
  const s = state.settings;
  return [
    pageHead("Categories"),
    h("div", { class: "rows" },
      CATEGORIES.map((cat) => {
        const enabled = Boolean(s.categories[cat]?.enabled);
        const count = state.listCounts[cat] ?? 0;
        const id = `cat-${cat}`;
        return h("div", { class: "row" },
          h("label", { class: "grow", for: id },
            h("span", { class: "title" }, CATEGORY_LABELS[cat]),
            h("span", { class: "small muted" }, `  ${count} ${count === 1 ? "site" : "sites"} in list`),
          ),
          h("input", {
            id, type: "checkbox", role: "switch", class: "switch",
            checked: enabled,
            disabled: strict() && enabled,
            onchange: (e) => update(
              (n) => { n.categories[cat] = { enabled: e.target.checked }; },
              `${CATEGORY_LABELS[cat]} ${e.target.checked ? "blocked" : "unblocked"}`,
            ),
          }),
        );
      }),
    ),
    //strict() && h("p", { class: "notice" }, "Strict Mode is on, so categories can be turned on but not off."),
  ];
}

// ---------- Blocked sites ----------

async function renderSites() {
  const s = state.settings;
  const error = h("p", { class: "error", role: "alert" });
  const input = h("input", { type: "text", id: "site-input", placeholder: "reddit.com", "aria-describedby": "site-error" });
  const selCtgry = h("select", { id: "website-category" },
    CATEGORIES.map(cat => h("option", { value: cat }, CATEGORY_LABELS[cat])),
    h("option", { value: "custom" }, "other"),
  );

  let userSelectedCtgry = false;
  selCtgry.addEventListener("change", () => { userSelectedCtgry = true; });
  input.addEventListener("input", () => {
    if (!userSelectedCtgry) {
      selCtgry.value = referCtgry(input.value.toLowerCase());
    }
  });

  error.id = "site-error";

  const add = (e) => {
    e.preventDefault();
    const domain = normalizeDomain(input.value);
    if (!domain) { error.textContent = "Enter a website address, like reddit.com."; return; }
    if (s.customSites.some((x) => x.domain === domain)) { error.textContent = `${domain} is already on your list.`; return; }
    //update((n) => { n.customSites.push({ domain, enabled: true }); }, `${domain} blocked`);
    const ctgry = selCtgry.value;
    update((sol) => { sol.customSites.push({ domain, enabled: ctgry == "custom", category: ctgry }); }, `${domain} blocked`);
  };

  const websiteRows = (site) => { 
    const ctgry = site.category || "custom";
    const followThrough = ctgry != "custom" && !site.enabled;
    const ctgryOn = ctgry != "custom" && s.categories[ctgry]?.enabled;

    return h("div", { class: "row" },
      h("div", { class: "grow" },
        h("p", { class: "title" }, site.domain),
        followThrough ? h("p", { class: "small muted" }, `Follows ${CATEGORY_LABELS[ctgry]} (${ctgryOn ? "on": "off"})`) : "",
      ),
      h("input", { 
        type: "checkbox", role: "switch", class: "switch", "aria-label": `Block domain: ${site.domain}`,
        checked: site.enabled,
        disabled: strict() && site.enabled,
        onchange: (e) => update((n) => { 
                const stLkup = n.customSites.findIndex(map => map.domain == site.domain);
                n.customSites[stLkup].enabled = e.target.checked; }), 
              }),
      h("button", { 
        class: "link danger", disabled: strict(),
        onclick: () => update((n) => { 
                const stLkup = n.customSites.findIndex(map => map.domain == site.domain);
                n.customSites.splice(stLkup, 1); }, `${site.domain} removed`), 
              }, "Remove")
    );
  };

  const grpByOrder = [...CATEGORIES, "custom"];
  const webGroups = grpByOrder
    .map(ctgry => ({ ctgry, sites: s.customSites.filter(site => (site.category || "custom") == ctgry) }))
    .filter(grp => grp.sites.length > 0);

  return [
    pageHead("Blocked sites"),
    h("form", { class: "form", onsubmit: add },
      h("label", { class: "field", for: "site-input" }, "Website", input),
      h("label", { class: "field", for: "website-category" }, "Web Categories", selCtgry),
      h("button", { class: "primary", type: "submit" }, "Add site"),
    ),
    error,
    /*
    h("div", { class: "rows" },
      s.customSites.length === 0
        ? h("p", { class: "empty" }, "No sites yet. Add one above, or use Block this site from the toolbar popup.")
        : s.customSites.map((site, i) => h("div", { class: "row" },
            h("span", { class: "grow title" }, site.domain),
            h("input", {
              type: "checkbox", role: "switch", class: "switch",
              "aria-label": `Block ${site.domain}`,
              checked: site.enabled,
              disabled: strict() && site.enabled,
              //onchange: (e) => update((n) => { n.customSites[i].enabled = e.target.checked; }),
              onchange: (e) => update((n) => { 
                const stLkup = n.customSites.findIndex(maps => maps.domain == site.domain);
                n.customSites[stLkup].enabled = e.target.checked; }),
            }),
            h("button", {
              class: "link danger",
              disabled: strict(),
              //onclick: () => update((n) => { n.customSites.splice(i, 1); }, `${site.domain} removed`),
              onclick: () => update((n) => { 
                const stLkup = n.customSites.findIndex(maps => maps.domain == site.domain);
                n.customSites.splice(stLkup, 1); }, `${site.domain} removed`),
            }, "Remove"),
          )),
    ), */
    ...(s.customSites.length == 0
      ? [h("div", { class: "rows" },
          h("p", { class: "empty" }, "No sites are shown yet. Please add one or block site from toolbar"))]
        : webGroups.map(grp => h("section", {},
          h("h2", {}, grp.ctgry == "custom" ? "Other" : CATEGORY_LABELS[grp.ctgry]),
          h("div", { class: "rows" }, grp.sites.map(websiteRows)),
      ))),
  ];
}

// ---------- Schedules ----------

async function renderSchedules() {
  const s = state.settings;
  const error = h("p", { class: "error", role: "alert" });

  const dayBoxes = DAY_NAMES.map((d, i) =>
    h("label", {}, h("input", { type: "checkbox", name: "day", value: i, checked: i >= 1 && i <= 5 }), h("span", {}, d)),
  );
  const targetBoxes = allTargets().map((t) =>
    h("label", {}, h("input", { type: "checkbox", name: "target", value: t }), describeTarget(t)),
  );

  const add = (e) => {
    e.preventDefault();
    const form = e.target;
    const days = [...form.querySelectorAll("input[name=day]:checked")].map((x) => Number(x.value));
    const targets = [...form.querySelectorAll("input[name=target]:checked")].map((x) => x.value);
    const start = form.start.value, end = form.end.value;
    if (!days.length) { error.textContent = "Pick at least one day."; return; }
    if (!targets.length) { error.textContent = "Pick at least one thing to block."; return; }
    if (!start || !end || start === end) { error.textContent = "Set a start and end time that differ."; return; }
    update((n) => {
      n.schedules.push({ id: crypto.randomUUID(), name: form.name.value.trim() || "Schedule", days, start, end, targets });
    }, "Schedule added");
  };

  const describeDays = (days) =>
    days.length === 7 ? "Every day"
      : days.join() === "1,2,3,4,5" ? "Weekdays"
      : days.map((d) => DAY_NAMES[d]).join(", ");

  return [
    pageHead("Schedules"),
    h("form", { class: "form", onsubmit: add, style: "display:grid;gap:0.9rem;align-items:start" },
      h("label", { class: "field" }, "Name", h("input", { type: "text", name: "name", placeholder: "Study hours" })),
      h("div", { class: "field" }, "Days", h("div", { class: "days" }, dayBoxes)),
      h("div", { style: "display:flex;gap:0.6rem" },
        h("label", { class: "field" }, "Start", h("input", { type: "time", name: "start", value: "09:00" })),
        h("label", { class: "field" }, "End", h("input", { type: "time", name: "end", value: "17:00" })),
      ),
      h("div", { class: "field" }, /*"Block during this time", */
        targetBoxes.length ? h("div", { class: "targets" }, targetBoxes) : h("span", { class: "muted" }, "Add sites first."),
      ),
      h("div", {}, h("button", { class: "primary", type: "submit" }, "Add schedule")),
    ),
    error,
    h("div", { class: "rows" },
      s.schedules.length === 0
        ? h("p", { class: "empty" }, "No schedules. Anything you block without a schedule stays blocked all day.")
        : s.schedules.map((sch, i) => h("div", { class: "row" },
            h("div", { class: "grow" },
              h("p", { class: "title" }, sch.name),
              h("p", { class: "small muted" },
                `${describeDays(sch.days)}, ${sch.start} to ${sch.end}. Blocks ${sch.targets.map(describeTarget).join(", ")}.`),
            ),
            h("button", {
              class: "link danger",
              disabled: strict(),
              onclick: () => update((n) => { n.schedules.splice(i, 1); }, "Schedule removed"),
            }, "Remove"),
          )),
    ),
  ];
}

// ---------- Daily limits ----------

async function renderLimits() {
  const s = state.settings;
  const usage = await getUsageToday();
  const error = h("p", { class: "error", role: "alert" });

  const add = (e) => {
    e.preventDefault();
    const raw = e.target.target.value.trim();
    // Accept a category key ("social"), its label ("Social media"), or any domain.
    const byLabel = CATEGORIES.find((c) => CATEGORY_LABELS[c].toLowerCase() === raw.toLowerCase());
    const target = CATEGORIES.includes(raw) ? raw : byLabel || normalizeDomain(raw);
    const minutes = Number(e.target.minutes.value);
    if (!target) { error.textContent = "Enter a website like youtube.com, or pick a category."; return; }
    //if (target) { error.textContent = "No limits were included"; return; }
    if (CATEGORIES.includes(target)) { error.textContent = "No limits were included"; return; }
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) { error.textContent = "Minutes must be a whole number from 1 to 1440."; return; }
    if (s.timeLimits.some((l) => l.target === target)) { error.textContent = `${describeTarget(target)} already has a limit.`; return; }
    update((n) => { n.timeLimits.push({ target, minutesPerDay: minutes }); }, "Limit added");
  };

  // Usage is tracked per domain; for a category you'll sum its domains in
  // the background. Here we show what's available for plain domains.
  const usedMinutes = (target) => Math.round((usage[target] || 0) / 60);

  return [
    pageHead("Daily limits"),
    h("form", { class: "form", onsubmit: add },
      h("label", { class: "field" }, "Site or category",
        h("input", { type: "text", name: "target", list: "limit-targets", placeholder: "youtube.com or a category" }),
        h("datalist", { id: "limit-targets" },
          s.customSites.map((site) => h("option", { value: site.domain }, describeTarget(site.domain))),
        ),
      ),
      h("label", { class: "field" }, "Minutes per day", h("input", { type: "number", name: "minutes", min: 1, max: 1440, value: 30, style: "width:7rem" })),
      h("button", { class: "primary", type: "submit" }, "Add limit"),
    ),
    error,
    h("div", { class: "rows" },
      s.timeLimits.length === 0
        ? h("p", { class: "empty" }, "No limits yet.")
        : s.timeLimits.map((lim, i) => {
            const used = usedMinutes(lim.target);
            const pct = Math.min(100, (used / lim.minutesPerDay) * 100);
            return h("div", { class: "row" },
              h("div", { class: "grow" },
                h("p", { class: "title" }, describeTarget(lim.target)),
                h("p", { class: "small muted" }, `${used} of ${lim.minutesPerDay} min used today`),
                h("div", { class: `meter${pct >= 100 ? " over" : ""}`, style: "margin-top:0.4rem" }, h("span", { style: `width:${pct}%` })),
              ),
              h("button", {
                class: "link danger",
                disabled: strict(),
                onclick: () => update((n) => { n.timeLimits.splice(i, 1); }, "Limit removed"),
              }, "Remove"),
            );
          }),
    ),
  ];
}

// ---------- Strict Mode ----------

async function renderStrict() {
  const s = state.settings;
  const active = strict();

  const start = async (e) => {
    e.preventDefault();
    const minutes = Number(e.target.duration.value);
    const ok = confirm(`Start Strict Mode for ${formatDuration(minutes * 60)}? You won't be able to loosen your settings until it ends.`);
    if (!ok) return;
    const res = await sendMessage({ type: "START_STRICT", minutes });
    if (!res?.ok) toast(res?.error || "Strict Mode didn't start. Check the service worker's START_STRICT handler.");
    state.settings = await getSettings();
    render();
  };

  const requestUnlock = async () => {
    const res = await sendMessage({ type: "REQUEST_UNLOCK" });
    toast(res?.ok ? `Unlocking in ${s.strictMode.unlockDelayMinutes} min` : "Unlock request wasn't handled yet.");
  };

  return [
    pageHead("Strict Mode"),
    h("div", { class: `strict-panel${active ? " active" : ""}` },
      active
        ? [
            h("p", { class: "title" }, `On for ${formatTimeLeft(s.strictMode.until)} more.`),
            h("p", { class: "muted" }, `Need out early? Requesting an unlock starts a ${s.strictMode.unlockDelayMinutes}-minute wait first.`),
            h("div", { class: "form", style: "margin-top:0.8rem" }, h("button", { onclick: requestUnlock }, "Request unlock")),
          ]
        : h("form", { class: "form", onsubmit: start },
            h("label", { class: "field" }, "Duration",
              h("select", { name: "duration" },
                [[30, "30 minutes"], [60, "1 hour"], [120, "2 hours"], [240, "4 hours"], [480, "8 hours"], [1440, "24 hours"], [25 * 1440, "25 days"],
                  [50 * 1440, "50 days"], [100 * 1440, "100 days"]]
                  .map(([v, t]) => h("option", { value: v, selected: v === 120 }, t)),
              ),
            ),
            h("button", { class: "primary", type: "submit" }, "Start Strict Mode"),
          ),
    ),
    h("section", {},
      h("h2", {}, "Unlock wait"),
      h("form", { class: "form", onsubmit: (e) => {
        e.preventDefault();
        const v = Number(e.target.delay.value);
        update((n) => { n.strictMode.unlockDelayMinutes = v; }, "Unlock wait saved");
      } },
        h("label", { class: "field" }, "Minutes to wait before an early unlock",
          h("input", { type: "number", name: "delay", min: 0, max: 120, value: s.strictMode.unlockDelayMinutes, disabled: active, style: "width:7rem" }),
        ),
        h("button", { type: "submit", disabled: active }, "Save"),
      ),
    ),
    /* h("p", { class: "notice" },
      "Strict Mode adds friction rather than a lock. Removing the extension from chrome://extensions still turns it off, and it only works in private windows if you allow it there."),*/
  ];
}

// ---------- Warning screen ----------

async function renderWarning() {
  const w = state.settings.warning;
  return [
    pageHead("Warning screen"),
    h("div", { class: "rows" },
      h("div", { class: "row" },
        h("label", { class: "grow", for: "notif" },
          h("p", { class: "title" }, "Show a notification"),
          //Also alert you with a system notification each time.
        ),
        h("input", {
          id: "notif", type: "checkbox", role: "switch", class: "switch", checked: w.showNotification,
          onchange: (e) => update((n) => { n.warning.showNotification = e.target.checked; }, "Saved"),
        }),
      ),
      h("div", { class: "row" },
        h("label", { class: "grow", for: "pause" },
          h("p", { class: "title" }, "Pause before leaving"),
          //Seconds before the Go back button becomes active.
        ),
        h("input", {
          id: "pause", type: "number", min: 0, max: 60, value: w.pauseSeconds, style: "width:5rem",
          disabled: strict(),
          onchange: (e) => update((n) => { n.warning.pauseSeconds = Math.max(0, Math.min(60, Number(e.target.value) || 0)); }, "Saved"),
        }),
      ),
    ),
    h("p", { class: "notice" },
      h("a", { href: chrome.runtime.getURL("pages/blocked.html?c=social&r=always"), target: "_blank" }, "Click here to preview the warning screen")),
  ];
}

// ---------- Your data ----------

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function renderData() {
  const attempts = await getAttempts();

  const exportAttempts = () => {
    const lines = ["timestamp,iso_time,category,domain,reason"];
    for (const a of attempts) {
      const cells = [a.timestamp, new Date(a.timestamp).toISOString(), a.category || "", a.domain || "", a.reason || ""];
      lines.push(cells.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(","));
    }
    download(`blockthissource-attempts-${new Date().toISOString().slice(0, 10)}.csv`, lines.join("\n"), "text/csv");
  };

  const exportUsage = async () => {
    //const usage = await getUsageToday();
    const siteUseRead = await chrome.storage.local.get(STORAGE_KEYS.USAGE);
    const usage = siteUseRead[STORAGE_KEYS.USAGE] || {};
    download(`blockthissource-usage-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(usage, null, 2), "application/json");
  };

  return [
    pageHead("Your data"),
    h("div", { class: "rows" },
      h("div", { class: "row" },
        h("div", { class: "grow" },
          h("p", { class: "title" }, "Blocked attempts"),
          //h("p", { class: "small muted" }, `${attempts.length} recorded; CSV is created with data referring to time, category, and site`),
        ),
        h("button", { onclick: exportAttempts, disabled: attempts.length === 0 }, "Export CSV"),
      ),
      h("div", { class: "row" },
        h("div", { class: "grow" },
          h("p", { class: "title" }, "Time used per day"),
          //h("p", { class: "small muted" }, "JSON is created with data referring to seconds per site on each given day"),
        ),
        h("button", { onclick: exportUsage }, "Export JSON"),
      ),
    ),
  ];
}

// ---------- start ----------

async function init() {
  state.settings = await getSettings();
  const counts = await Promise.all(CATEGORIES.map(countListDomains));
  CATEGORIES.forEach((c, i) => { state.listCounts[c] = counts[i]; });

  window.addEventListener("hashchange", () => { render(); $("#main").focus(); });

  // Stay in sync if the popup (or another dashboard window) changes settings.
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area === "local" && changes[STORAGE_KEYS.SETTINGS]) {
      state.settings = await getSettings();
      render();
    }
  });

  // Refresh countdowns once a minute.
  setInterval(renderSideStatus, 60_000);

  render();
}

init();
