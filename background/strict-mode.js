// ---------------------------------------------------------------------
// LEARN FIRST: Walkthrough Step 7
//   - chrome.alarms reference: developer.chrome.com/docs/extensions/reference/api/alarms
//   - javascript.info: "Array methods" (find, some, every) for comparing settings
//   - Test cases: STRICT_CASES in evaluation/3_feature_correctness.py
//   - Design rules: design doc section 6.5
// Full learning path: docs/LEARNING_RESOURCES.md
// ---------------------------------------------------------------------

import { getSettings } from "../shared/storage.js";
import { CATEGORIES, STORAGE_KEYS, ALARMS } from "../shared/constants.js";

// Strict Mode = friction, not an unbreakable lock.
// (A user can always remove the extension; document that as a limitation.)

export async function rqtUnlocSM() {
  const rqtSet = await getSettings();
  if (!rqtSet.strictMode.active) {
    return
  }
  await chrome.alarms.create(ALARMS.STRICT_UNLOCK, { delayInMinutes: rqtSet.strictMode.unlockDelayMinutes });
}

export async function startStrictMode(minutes) {
  // TODO 1: set settings.strictMode.active = true and .until = now + minutes.
  // Create the ALARMS.STRICT_EXPIRY alarm for that time.

  const smSet = await getSettings();

  const strtModET = Date.now() + minutes * 60 * 1000;
  smSet.strictMode.active = true;
  smSet.strictMode.until = strtModET;
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 100 * 1440) {
    throw new Error("Strict Mode must be set between 1 min to 100 days");
  }
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: smSet });

  await chrome.alarms.create(ALARMS.STRICT_EXPIRY, { when: strtModET });
}

export async function handleStrictExpiry() {
  // TODO 2: set strictMode.active = false, notify the user it has ended.

  const strEx = await getSettings();
  strEx.strictMode.active = false;
  strEx.strictMode.until = null;
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: strEx });
  await chrome.alarms.clear(ALARMS.STRICT_UNLOCK);
}

function siteBlocked(site, settings) {
  const ctgry = site.category || "custom";
  return site.enabled == true || (ctgry != "custom" && settings.categories[ctgry]?.enabled == true);
}

export function isChangeAllowed(oldSettings, newSettings) {
  // TODO 3: while Strict Mode is active, allow changes that make blocking
  // STRICTER (add a site, enable a category) and reject changes that make
  // it looser. This is a nice design point to discuss in your paper under
  // "acceptable enforcement mechanisms."

  const sm = oldSettings.strictMode;

  if (!sm.active || Date.now() >= sm.until) {
    return true;
  }

  for (const cg of CATEGORIES) {
    if (oldSettings.categories[cg].enabled && !newSettings.categories[cg].enabled) {
      return false;
    }
  }

  for (const st of oldSettings.customSites) {
    if (!siteBlocked(st, oldSettings)) { continue; }
    const connection = newSettings.customSites.find(site => site.domain == st.domain);
    if (!connection || !siteBlocked(connection, newSettings)) { return false; }
  }

  for (const schdl of oldSettings.schedules) {
    //
    const initTxt = JSON.stringify(schdl);
    const rmnTxt = newSettings.schedules.some(detectedSchedule => JSON.stringify(detectedSchedule) == initTxt);
    if (!rmnTxt) {
      return false;
    }
  }

  for (const tmLmt of oldSettings.timeLimits) {
    const tmLmtMatch = newSettings.timeLimits.find(detectTmLmt => detectTmLmt.target == tmLmt.target);
    if (!tmLmtMatch || tmLmtMatch.minutesPerDay > tmLmt.minutesPerDay) {
      return false;
    }
  }

  if (!newSettings.strictMode.active) {
    return false;
  }
  if (newSettings.strictMode.until < sm.until) {
    return false;
  }
  if (newSettings.strictMode.unlockDelayMinutes < sm.unlockDelayMinutes) {
    return false;
  }
  if (newSettings.warning.pauseSeconds < oldSettings.warning.pauseSeconds) {
    return false;
  }

  return true;
}
