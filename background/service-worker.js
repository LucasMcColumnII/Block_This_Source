// ---------------------------------------------------------------------
// LEARN FIRST: Walkthrough Step 5
//   - developer.chrome.com: "Extension service worker basics" and "Debug extensions"
//   - developer.chrome.com: "Message passing" (for onMessage)
//   - chrome.runtime reference: developer.chrome.com/docs/extensions/reference/api/runtime
//   - chrome.alarms reference: developer.chrome.com/docs/extensions/reference/api/alarms
//   - javascript.info: "The switch statement"
// Full learning path: docs/LEARNING_RESOURCES.md
// ---------------------------------------------------------------------

// The extension's "brain". It has no UI and Chrome may stop it when idle,
// so never keep important state in variables here — keep it in storage.

import { ALARMS, STORAGE_KEYS } from "../shared/constants.js";
import { getSettings } from "../shared/storage.js";
import { rebuildAllRules } from "./rules.js";
import { evaluateSchedules } from "./scheduler.js";
import { startUsageTracking, resetDailyUsage, checkVisitTime, evalTimeLimits } from "./usage-tracker.js";
import { handleStrictExpiry, rqtUnlocSM, startStrictMode } from "./strict-mode.js";

// 1. First install / update
chrome.runtime.onInstalled.addListener(async () => {

  // TODO 1: save DEFAULT_SETTINGS if no settings exist yet.
  // TODO 2: create alarms:
  //   - ALARMS.SCHEDULE_CHECK every 1 minute
  //   - ALARMS.DAILY_RESET at the next local midnight, repeating daily
  // TODO 3: call rebuildAllRules().
  
  /* Won't worry about including getSettings() because it will automatically
  handle the return of defaults when nothing is saved */

  const mdgnt = new Date();
  mdgnt.setHours(24, 0, 0, 0);

  await chrome.alarms.create(ALARMS.SCHEDULE_CHECK, { periodInMinutes: 1 });
  await chrome.alarms.create(ALARMS.DAILY_RESET, { when: mdgnt.getTime() });
  await rebuildAllRules();
});

// 2. Browser start-up (alarms survive restarts, but rules should be refreshed)
chrome.runtime.onStartup.addListener(async () => {
  const strictModeStartup = await getSettings();
  if (strictModeStartup.strictMode.active && Date.now() >= strictModeStartup.strictMode.until) {
    await handleStrictExpiry();
  }
  // TODO 4: call rebuildAllRules().
  await rebuildAllRules();
});

// 3. Settings changed from the options page or popup
chrome.storage.onChanged.addListener((changes, area) => {
  // TODO 5: if the settings key changed in "local", call rebuildAllRules().
  if (area == "local" && STORAGE_KEYS.SETTINGS in changes) {
    rebuildAllRules();
  }
});

// 4. Timers
chrome.alarms.onAlarm.addListener(async (alarm) => {
  switch (alarm.name) {
    case ALARMS.SCHEDULE_CHECK:
      // TODO 6: evaluateSchedules(), then rebuild rules if anything changed.
      await checkVisitTime();
      const schedMod = await evaluateSchedules();
      const lmtMod = await evalTimeLimits();
      if (schedMod || lmtMod) { await rebuildAllRules(); }
      break;
    case ALARMS.DAILY_RESET:
      // TODO 7: resetDailyUsage(), then rebuild rules (time limits unlock).
      await resetDailyUsage();
      await rebuildAllRules();
      const mdgnt = new Date();
      mdgnt.setHours(24,0,0,0);
      await chrome.alarms.create(ALARMS.DAILY_RESET, { when: mdgnt.getTime() });
      break;
    case ALARMS.STRICT_EXPIRY:
      // TODO 8: handleStrictExpiry().
      await handleStrictExpiry();
      break;
    case ALARMS.STRICT_UNLOCK:
      // TODO 9: the unlock wait finished -> end Strict Mode early.
      await handleStrictExpiry();
      break;
  }
});

// 5. Messages from pages (popup, options, blocked page)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

  // The dashboard already sends these (see docs/WALKTHROUGH.md, step 5):
  //   { type: "START_STRICT", minutes }  -> startStrictMode(minutes), reply { ok: true }
  //   { type: "REQUEST_UNLOCK" }         -> create ALARMS.STRICT_UNLOCK after
  //                                         unlockDelayMinutes, reply { ok: true }
  // Remember: return true if you'll call sendResponse asynchronously.
  
  if (message.type == "START_STRICT") {
    startStrictMode(message.minutes)
      .then(() => sendResponse({ ok: true }))
      .catch(messageErr => sendResponse({ ok: false, error: messageErr.message }));
    return true;
  }
  if (message.type == "REQUEST_UNLOCK") {
    rqtUnlocSM()
      .then(() => sendResponse({ ok: true }))
      .catch(sendErr => sendResponse({ ok: false, error: sendErr.message}));
    //chrome.alarms.create(ALARMS.STRICT_UNLOCK, { delayInMinutes: unlockDelayMinutes });
    return true;
  }
});

startUsageTracking();
