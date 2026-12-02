import { getSettings, saveSettings, getAttempts, getUsageToday } from "../shared/storage.js";
import { CATEGORIES, CATEGORY_LABELS } from "../shared/constants.js";
import {
  $, h, normalizeDomain, isStrictActive, attemptsToday, formatDuration,
  formatTimeLeft, openDashboardWindow, toast,
} from "./ui.js";
import { referCtgry } from "../shared/categories.js";

const state = { settings: null, currentDomain: null };

async function update(mutate, message) {
  const next = structuredClone(state.settings);
  mutate(next);
  try {
    await saveSettings(next); // saveSettings enforces Strict Mode (your logic)
    state.settings = next;
    if (message) toast(message);
  } catch (err) {
    toast(err.message || "That change isn't allowed right now");
  }
  render();
}

function renderStatus() {
  const s = state.settings;
  const el = $("#status");
  if (isStrictActive(s)) {
    el.textContent = `Strict Mode, ${formatTimeLeft(s.strictMode.until)} left`;
    el.className = "pill strict";
    return;
  }
  const on = CATEGORIES.filter((c) => s.categories[c]?.enabled).length
    + s.customSites.filter((x) => x.enabled).length;
  el.textContent = on ? `${on} blocking` : "Nothing blocked";
  el.className = "pill";
}

function renderCurrent() {
  const s = state.settings;
  const btn = $("#block-current");
  $("#current-site").textContent = state.currentDomain || "A browser page";
  const already = s.customSites.some((x) => x.domain === state.currentDomain);
  btn.disabled = !state.currentDomain || already;
  btn.textContent = already ? "Already blocked" : "Block this site";
}

function renderCategories() {
  const s = state.settings;
  const strict = isStrictActive(s);
  $("#categories").replaceChildren(
    ...CATEGORIES.map((cat) => {
      const enabled = Boolean(s.categories[cat]?.enabled);
      const id = `cat-${cat}`;
      return h("div", { class: "row" },
        h("label", { class: "grow", for: id }, CATEGORY_LABELS[cat]),
        h("input", {
          id, type: "checkbox", role: "switch", class: "switch",
          checked: enabled,
          // In Strict Mode you can turn blocking on, but not off.
          disabled: strict && enabled,
          onchange: (e) => update(
            (n) => { n.categories[cat] = { enabled: e.target.checked }; },
            `${CATEGORY_LABELS[cat]} ${e.target.checked ? "blocked" : "unblocked"}`,
          ),
        }),
      );
    }),
  );
}

async function renderToday() {
  const [attempts, usage] = await Promise.all([getAttempts(), getUsageToday()]);
  const count = attemptsToday(attempts).length;
  const seconds = Object.values(usage).reduce((a, b) => a + b, 0);
  $("#today").textContent =
    `${count} blocked ${count === 1 ? "attempt" : "attempts"}. ` +
    `${formatDuration(seconds)} on tracked sites.`;
}

function render() {
  renderStatus();
  renderCurrent();
  renderCategories();
  $("#start-strict").hidden = isStrictActive(state.settings);
}

async function init() {
  state.settings = await getSettings();

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.currentDomain = tab?.url?.startsWith("http") ? normalizeDomain(tab.url) : null;

  $("#block-current").addEventListener("click", () => {
    const domain = state.currentDomain;
    if (!domain) { return; }
    if (state.settings.customSites.some(p => p.domain == domain)) { return; }
    const ctgry = referCtgry(domain);
    update((n) => { n.customSites.push({ domain, enabled: true, category: ctgry }); }, `${domain} blocked`);
  });
  $("#open-dashboard").addEventListener("click", async () => {
    await openDashboardWindow();
    window.close();
  });
  $("#start-strict").addEventListener("click", async () => {
    await openDashboardWindow("strict");
    window.close();
  });

  render();
  renderToday();
}

init();
