// ---------------------------------------------------------------------
// LEARN FIRST: Walkthrough Step 1 (build this file first)
//   - chrome.storage reference: developer.chrome.com/docs/extensions/reference/api/storage
//   - javascript.info: "Promises, async/await" (the whole chapter)
//   - javascript.info: "Objects" and MDN "Spread syntax (...)"
//   - MDN "throw" and "Error" (for the Strict Mode check in saveSettings)
// Full learning path: docs/LEARNING_RESOURCES.md
// ---------------------------------------------------------------------

/* Adding todayKey() function */
export function todayKey(tdy = new Date()) {
  const date = String(tdy.getDate()).padStart(2, "0");
  const year = tdy.getFullYear();
  const month = String(tdy.getMonth() + 1).padStart(2, "0");
  //Won't need: const day = today.getDay();
  //String(date).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

// Data model + storage helpers. Every other file reads/writes through here.
import { STORAGE_KEYS } from "./constants.js";
import { isChangeAllowed } from "../background/strict-mode.js";

// The full shape of the user's settings. Designing this first makes the
// rest of the extension much easier to reason about.
export const DEFAULT_SETTINGS = {
  categories: {
    social:   { enabled: false },
    adult:    { enabled: false },
    gambling: { enabled: false },
    games:    { enabled: false },
  },

  // Sites the user adds by hand, e.g. { domain: "example.com", enabled: true }
  customSites: [],

  // Block windows, e.g. { id, days: [1,2,3,4,5], start: "09:00", end: "17:00",
  //                        targets: ["social", "example.com"] }
  schedules: [],

  // Daily allowances, e.g. { target: "youtube.com", minutesPerDay: 30 }
  timeLimits: [],

  strictMode: {
    active: false,
    until: null,            // timestamp (ms) when Strict Mode ends
    unlockDelayMinutes: 10, // friction before changes are allowed
  },

  warning: {
    showNotification: true, // system notification on each block
    pauseSeconds: 5,        // "take a breath" countdown on the warning page
  },
};

export async function getSettings() {
  // TODO: read STORAGE_KEYS.SETTINGS from chrome.storage.local.
  // If nothing is saved yet, return DEFAULT_SETTINGS.
  // Hint: merge saved values over the defaults so new fields you add later
  // don't break older saved data.
  const getKey = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const storeRes = getKey[STORAGE_KEYS.SETTINGS];
  if (storeRes == null) {
    return structuredClone(DEFAULT_SETTINGS);
  }
  
  const defaultVal = structuredClone(DEFAULT_SETTINGS);
  return {
    ...defaultVal, ...storeRes,
    categories: {...defaultVal.categories, ...storeRes.categories},

    strictMode: {...defaultVal.strictMode, ...storeRes.strictMode},

    warning: {...defaultVal.warning, ...storeRes.warning}
  };
}

export async function saveSettings(settings) {
  // TODO: write settings to chrome.storage.local.
  // Before saving, check Strict Mode with isChangeAllowed() from
  // background/strict-mode.js. If the change loosens blocking, throw
  //   new Error("Strict Mode is on, so this can't be turned off yet")
  // The popup and dashboard catch that error and show its message.
  const initialSet = await getSettings();
  if (isChangeAllowed(initialSet, settings) == false) {
    throw new Error("Sorry, strict mode has been activated");
  }
  await chrome.storage.local.set({[STORAGE_KEYS.SETTINGS]: settings});
}

export async function getAttempts() {
  // TODO: return the attempts array (empty array if none).
  const readAttempts = await chrome.storage.local.get(STORAGE_KEYS.ATTEMPTS);
  const obtainRead = readAttempts[STORAGE_KEYS.ATTEMPTS];
  if (obtainRead == null) {
    return [];
  } else {
    return obtainRead;
  }
}

export async function logAttempt({ category, domain, reason, timestamp }) {
  // TODO: append one record to STORAGE_KEYS.ATTEMPTS.
  // This log is your main evaluation dataset ("access attempts over time").

  /*
  chrome.storage.local.get([STORAGE_KEYS.ATTEMPTS], function (atmptLog) {
    const currentTry = atmptLog[STORAGE_KEYS.ATTEMPTS] || [];

    const addRecord = {
      category,
      domain,
      reason,
      timestamp
    };

    currentTry.push(addRecord);

    chrome.storage.local.set({
      [STORAGE_KEYS.ATTEMPTS]: currentTry
    }, function() {
      console.log("Successfully added log");
    });
  });
  */
  const currentAtmpt = await getAttempts();
  currentAtmpt.push({ category, domain, reason, timestamp });
  await chrome.storage.local.set({ [STORAGE_KEYS.ATTEMPTS]: currentAtmpt });
}


export async function addUsageSeconds(domain, seconds) {
  // TODO: add seconds to today's total for this domain in STORAGE_KEYS.USAGE.
  // Suggested shape: { "2026-10-01": { "youtube.com": 1260, ... } }

  /* dK means the key for that day; original variable name was dayKey */ const dK = todayKey();
  const currentDayTime = await chrome.storage.local.get(STORAGE_KEYS.USAGE);
  const obtainCurrentTime = currentDayTime[STORAGE_KEYS.USAGE] || {};
 
  if (obtainCurrentTime[dK] == null) {
    obtainCurrentTime[dK] = {};
  }

  obtainCurrentTime[dK][domain] = (obtainCurrentTime[dK][domain] || 0) + seconds;
  await chrome.storage.local.set({ [STORAGE_KEYS.USAGE]: obtainCurrentTime});
}

export async function getUsageToday() {
  // TODO: return today's { domain: seconds } object.
  const dK = todayKey();
  const readUsage = await chrome.storage.local.get(STORAGE_KEYS.USAGE);
  const obtainReadUsage = readUsage[STORAGE_KEYS.USAGE];
  if (obtainReadUsage == null) {
    return {};
  } else {
    return obtainReadUsage[dK] || {};
  }
}
