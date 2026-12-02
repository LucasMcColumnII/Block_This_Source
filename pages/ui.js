// Small UI helpers shared by the popup, dashboard, and warning page.
// Nothing in here blocks anything — that logic lives in background/.

import { CATEGORY_LABELS } from "../shared/constants.js";

export const $ = (sel, root = document) => root.querySelector(sel);

// Tiny element builder: h("button", { class: "primary", onclick: fn }, "Save")
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on") && typeof value === "function") {
      el.addEventListener(key.slice(2), value);
    } else if (key === "class") {
      el.className = value;
    } else if (value === true) {
      el.setAttribute(key, "");
    } else {
      el.setAttribute(key, value);
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

// "https://www.Reddit.com/r/x" -> "reddit.com"; invalid input -> null
export function normalizeDomain(input) {
  let text = (input || "").trim().toLowerCase();
  if (!text) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(text)) text = "https://" + text;
  try {
    const host = new URL(text).hostname.replace(/^www\./, "");
    return /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

export function describeTarget(target) {
  return CATEGORY_LABELS[target] || target;
}

export function isStrictActive(settings) {
  const s = settings.strictMode;
  return Boolean(s && s.active && (!s.until || s.until > Date.now()));
}

export function isSameDay(a, b = new Date()) {
  const d = new Date(a);
  return d.getFullYear() === b.getFullYear() && d.getMonth() === b.getMonth() && d.getDate() === b.getDate();
}

export function attemptsToday(attempts) {
  return attempts.filter((a) => isSameDay(a.timestamp));
}

export function formatDuration(seconds) {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rest = mins % 60;
  if (hrs >= 24) {
    /* Add text here */
    const daysOfTheWeek = Math.floor(hrs / 24);
    const restDeviceHrs = hrs % 24;
    const dayDesc = `${daysOfTheWeek} ${daysOfTheWeek == 1 ? "day" : "days"}`;
    return restDeviceHrs ? `${dayDesc} ${restDeviceHrs} h` : dayDesc;
  }
  return rest ? `${hrs} h ${rest} min` : `${hrs} h`;
}

export function formatTimeLeft(untilMs) {
  const secs = Math.max(0, (untilMs - Date.now()) / 1000);
  return formatDuration(secs);
}

export function ordinal(n) {
  const rem10 = n % 10, rem100 = n % 100;
  if (rem10 === 1 && rem100 !== 11) return `${n}st`;
  if (rem10 === 2 && rem100 !== 12) return `${n}nd`;
  if (rem10 === 3 && rem100 !== 13) return `${n}rd`;
  return `${n}th`;
}

// Messages to the service worker. Returns null (instead of throwing) if the
// worker hasn't implemented a handler yet, so the UI keeps working.
export async function sendMessage(message) {
  try {
    return (await chrome.runtime.sendMessage(message)) ?? null;
  } catch (err) {
    console.warn("No response for", message.type, err);
    return null;
  }
}

// Opens the dashboard as its own window (the AppBlock/BlockSite-style panel).
export async function openDashboardWindow(section = "") {
  const url = chrome.runtime.getURL(`pages/dashboard.html${section ? "#" + section : ""}`);
  await chrome.windows.create({ url, type: "popup", width: 1040, height: 760 });
}

let toastTimer;
export function toast(message) {
  let el = $(".toast");
  if (!el) {
    el = h("div", { class: "toast", role: "status", "aria-live": "polite" });
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
}

// Reads a category list only to display counts in the UI.
export async function countListDomains(category) {
  try {
    const res = await fetch(chrome.runtime.getURL(`lists/${category}.json`));
    return (await res.json()).length;
  } catch {
    return 0;
  }
}
