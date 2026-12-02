// ---------------------------------------------------------------------
// LEARN FIRST: Walkthrough Step 8 (the trickiest; do it last)
//   - chrome.tabs reference: developer.chrome.com/docs/extensions/reference/api/tabs
//   - chrome.windows reference: developer.chrome.com/docs/extensions/reference/api/windows
//   - chrome.idle reference: developer.chrome.com/docs/extensions/reference/api/idle
//   - chrome.storage reference, the storage.session section: developer.chrome.com/docs/extensions/reference/api/storage
//   - MDN "Date.now()"
// Full learning path: docs/LEARNING_RESOURCES.md
// ---------------------------------------------------------------------

// Daily time limits need to know how long each site has been in use.
/* chrome.idle.setDetectionInterval(15); */

chrome.idle.setDetectionInterval(60);

import { STORAGE_KEYS } from "../shared/constants.js";
import { addUsageSeconds, getUsageToday, getSettings, todayKey } from "../shared/storage.js";

export function obtainWebDomain(url) {
  try {
    const parseWebAddress = new URL(url);

    if (parseWebAddress.protocol != "https:" && parseWebAddress.protocol != "http:") {
      return null;
    }
    return parseWebAddress.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export async function initiateTrack(webDomain) {
  if (webDomain == null) {
    return
  }
  await chrome.storage.session.set({ trackingSourcePoint: { domain: webDomain, start: Date.now() }});
}

export async function checkVisitTime() {
  const readCheckPoint = await chrome.storage.session.get("trackingSourcePoint");
  const obtainRCP = readCheckPoint["trackingSourcePoint"];
  if (obtainRCP == null) {
    return
  }
  await terminateTrack();
  await initiateTrack(obtainRCP.domain);
}

export async function terminateTrack() {
  const readKey = await chrome.storage.session.get("trackingSourcePoint");
  const grabSource = readKey["trackingSourcePoint"];
  if (grabSource == null) {
    return
  }

  const secElapsed = Math.round((Date.now() - grabSource.start)/1000);
  if (secElapsed > 0) {
    await addUsageSeconds(grabSource.domain, secElapsed);
  }
  await chrome.storage.session.remove("trackingSourcePoint");
}

export async function evalTimeLimits() {
  /*
  Model should be similar to evaluateSchedules() from scheduler.js
  const initEvalSetting = await getSettings();
    const scheduleArr = [];
    for (const schedAsgnmt of initEvalSetting.schedules) {
      if (isWithinWindow(schedAsgnmt)) {
        scheduleArr.push(...schedAsgnmt.targets);
      }
    }
    const presentValue = JSON.stringify(scheduleArr.sort());
  
    const recordedValue = await chrome.storage.session.get("effectiveSchedulePoint");
    const priorValue = recordedValue["effectiveSchedulePoint"];
    await chrome.storage.session.set({ effectiveSchedulePoint: presentValue });
  
    return presentValue !== priorValue; 
  */
  const tmLimSet = await getSettings();
  const tmLitUsage = await getUsageToday();
  const arrLim = [];

  for (const limAsgn of tmLimSet.timeLimits) {
    if ((tmLitUsage[limAsgn.target] || 0) >= limAsgn.minutesPerDay * 60) {
      //arrLim.push(...limAsgn.targets);  Produces an error
      arrLim.push(limAsgn.target);
    }
  }

  const currentTime = JSON.stringify(arrLim.sort());
  const recordedTime = await chrome.storage.session.get("tmLmtPoint");
  const previousTime = recordedTime["tmLmtPoint"];
  await chrome.storage.session.set({ tmLmtPoint: currentTime });
  return currentTime != previousTime;
}

export async function browserTabSwitch(webTab) {
  //
  await terminateTrack();
  const newSite = obtainWebDomain(webTab.url);
  await initiateTrack(newSite);
  /* if (initiateTabSwitch == null) {
    return
  } */
}

export function startUsageTracking() {
  // TODO 1: estimate active time on the foreground tab's domain.
  // Useful building blocks:
  //   chrome.tabs.onActivated / chrome.tabs.onUpdated -> which site is in front
  //   chrome.windows.onFocusChanged                  -> browser lost focus?
  //   chrome.idle.onStateChanged                     -> user walked away?
  // Record the start time in chrome.storage.session when a site comes into
  // focus; when it leaves focus, add the elapsed seconds with addUsageSeconds().
  // Why session storage: the service worker can be shut down at any time.
  //
  // After adding time, check whether the site passed its daily limit; if so,
  // rebuild rules and (optionally) show a chrome.notifications warning.

  chrome.tabs.onActivated.addListener(async (tabActivationInfo) => {
    const info = await chrome.tabs.get(tabActivationInfo.tabId);
    await browserTabSwitch(info);
  });

  chrome.tabs.onUpdated.addListener(async (tabId, tabChange, webTab) => {
    if (tabChange.url && webTab.active == true) {
      await browserTabSwitch(webTab);
    }
  });

  chrome.windows.onFocusChanged.addListener(async (browseWindowId) => {
    if (browseWindowId == chrome.windows.WINDOW_ID_NONE) {
      await terminateTrack();
      return
    }
    const [webTab] = await chrome.tabs.query({ active: true, windowId: browseWindowId });
    if (webTab) {
     await browserTabSwitch(webTab);
    }
  });

  chrome.idle.onStateChanged.addListener(async (userTabState) => {
    //
    if (userTabState != "active") {
      await terminateTrack();
      return
    }
    const [webTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (webTab) {
      await browserTabSwitch(webTab);
    }
  });
}

/*
export function todayKey(tdy = new Date()) {
  // 
  const date = String(tdy.getDate()).padStart(2, "0");
  const year = tdy.getFullYear();
  const month = String(tdy.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-${date}`;
} */


export async function resetDailyUsage() {
  // TODO 2: drop usage entries older than today (keep a few days if you want
  // them for your evaluation — or export first).

  // co means the cutoff of the date
  
  const co = new Date();
  co.setDate(co.getDate() - 14);

  const ctValue = todayKey(co);
  const usageDetect = await chrome.storage.local.get(STORAGE_KEYS.USAGE);
  const obtainUsage = usageDetect[STORAGE_KEYS.USAGE] || {};

  for (const id of Object.keys(obtainUsage)) {
    if (id < ctValue) {
      delete obtainUsage[id];
    }
  }

  await chrome.storage.local.set({ [STORAGE_KEYS.USAGE]: obtainUsage });
}
