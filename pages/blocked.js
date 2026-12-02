// The warning screen. The blocking rules redirect here with query parameters
// (see docs/WALKTHROUGH.md, "Redirect contract"):
//   c      category key ("social", "gambling", ...) or "custom"
//   d      domain (for custom sites and time limits)
//   r      reason: "always" | "schedule" | "limit"
//   until  optional timestamp (ms) when this block ends

import { logAttempt, getAttempts, getSettings } from "../shared/storage.js";
import { CATEGORY_LABELS } from "../shared/constants.js";
import { $, attemptsToday, ordinal, openDashboardWindow } from "./ui.js";

const RING_LENGTH = 339.3; // 2 * PI * r (r = 54)

function readParams() {
  const p = new URLSearchParams(location.search);
  return {
    category: p.get("c") || "custom",
    domain: p.get("d") || "",
    reason: p.get("r") || "always",
    until: Number(p.get("until")) || null,
  };
}

function headline({ category, domain }) {
  if (category !== "custom" && CATEGORY_LABELS[category]) return `${CATEGORY_LABELS[category]} is blocked`;
  return domain ? `${domain} is blocked` : "This site is blocked";
}

function reasonText({ reason, until }) {
  const time = until ? new Date(until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
  if (reason === "schedule") return time ? `It's part of a schedule that ends at ${time}.` : "It's part of an active schedule.";
  if (reason === "limit") return "You've used today's time for this. It opens again at midnight.";
  return "You chose to block this. Take a moment before moving on.";
}

function startPause(seconds) {
  const button = $("#go-back");
  const count = $("#ring-count");
  const progress = $("#ring-progress");
  const live = $("#pause-text");

  if (seconds <= 0) {
    button.disabled = false;
    count.textContent = "";
    progress.style.strokeDashoffset = RING_LENGTH;
    return;
  }

  let left = seconds;
  const tick = () => {
    count.textContent = left;
    progress.style.strokeDashoffset = RING_LENGTH * (1 - left / seconds);
    if (left === 0) {
      clearInterval(timer);
      count.textContent = "";
      button.disabled = false;
      live.textContent = "You can go back now.";
      button.focus();
    }
    left -= 1;
  };
  live.textContent = `Pausing for ${seconds} seconds.`;
  tick();
  const timer = setInterval(tick, 1000);
}

async function goBack() {
  if (history.length > 1) {
    history.back();
  } else {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.id) chrome.tabs.remove(tab.id);
  }
}

async function init() {
  const params = readParams();

  $("#headline").textContent = headline(params);
  $("#reason").textContent = reasonText(params);
  document.title = `${headline(params)} | BlockThisSource!`;

  // Every load of this page is one attempt: your evaluation data.
  await logAttempt({
    category: params.category,
    domain: params.domain,
    reason: params.reason,
    timestamp: Date.now(),
  });

  const [attempts, settings] = await Promise.all([getAttempts(), getSettings()]);
  const same = attemptsToday(attempts).filter((a) => a.category === params.category && (params.category !== "custom" || a.domain === params.domain));
  if (same.length > 0) $("#stats").textContent = `This is your ${ordinal(same.length)} attempt today.`;

  startPause(settings.warning?.pauseSeconds ?? 5);

  $("#go-back").addEventListener("click", goBack);
  $("#open-dashboard").addEventListener("click", () => openDashboardWindow());
}

init();
