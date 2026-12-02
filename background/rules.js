// ---------------------------------------------------------------------
// LEARN FIRST: Walkthrough Steps 2-4
//   - chrome.declarativeNetRequest reference: developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest
//   - Sample: github.com/GoogleChrome/chrome-extensions-samples, folder api-samples/declarativeNetRequest
//   - MDN "Using the Fetch API" (for loadCategoryList)
//   - javascript.info: "Array methods" (map, filter, flat)
// Full learning path: docs/LEARNING_RESOURCES.md
// ---------------------------------------------------------------------

// Turns settings into declarativeNetRequest rules.
// This file is the heart of "Block a set list of sources."

import { CATEGORIES, RULE_ID_RANGES } from "../shared/constants.js";
import { getSettings, getUsageToday } from "../shared/storage.js";
import { isTargetScheduledNow } from "./scheduler.js";

export async function loadCategoryList(category) {
  // TODO 1: fetch(chrome.runtime.getURL(`lists/${category}.json`)) and return
  // the array of domains.

  const findCtgy = await fetch(chrome.runtime.getURL(`lists/${category}.json`));
  return await findCtgy.json();
}

export function buildCategoryRule(category, domains, ruleId, reasonNoted) {
  // TODO 2: return ONE rule for the whole category.
  // Design hint: a single rule can match many domains through
  // condition.requestDomains, which is far more efficient than one rule per
  // site and stays well under Chrome's rule limits.
  //   - action: redirect to /pages/blocked.html?c=<category>&r=<reason>
  //     (look up "extensionPath" in the redirect docs). The warning page
  //     reads these parameters; see "Redirect contract" in the walkthrough.
  //   - condition: requestDomains + resourceTypes ["main_frame"]
  //     (main_frame = only full page loads, not images/scripts)

  const constructRule = {
    id: ruleId,
    priority: 1,
    action: { type:"redirect", redirect: { extensionPath: `/pages/blocked.html?c=${category}&r=${reasonNoted}` } },
    condition: { requestDomains: domains, resourceTypes: ["main_frame"]}
  };
  return constructRule;
}

export function buildCustomSiteRule(domain, ruleId, reasonNoted, ctgry="custom") {
  // TODO 3: same idea for one user-added site, redirecting with
  // ?c=custom&d=<domain>&r=<reason> so the warning page names the site.

  const constructSiteRule = {
    id: ruleId,
    priority: 1,
    action: { type:"redirect", redirect: { extensionPath: `/pages/blocked.html?c=${ctgry}&d=${domain}&r=${reasonNoted}` } },
    condition: { requestDomains: [domain], resourceTypes: ["main_frame"]}
  };
  return constructSiteRule;
}

export async function rebuildAllRules() {
  // TODO 4:
  // 1. const settings = await getSettings();
  // 2. For each enabled category -> buildCategoryRule(...)
  //    For each enabled custom site -> buildCustomSiteRule(...)
  //    For schedules: only include targets where isTargetScheduledNow() is
  //    true, OR where the target is always-on (no schedule).
  //    For time limits: include targets whose usage today >= their limit.
  // 3. Get existing dynamic rules (getDynamicRules), then call
  //    updateDynamicRules({ removeRuleIds: [...all old ids], addRules: [...] })
  //    Removing everything and re-adding is simpler and less error-prone
  //    than patching individual rules.
  
  const btsSettingConfig = await getSettings();
  const appBlockRule = [];

  for (let btsAppBlock=0; btsAppBlock<CATEGORIES.length; btsAppBlock++) {
    const ctgy = CATEGORIES[btsAppBlock];
    let reasonNoted = null;
    if (btsSettingConfig.categories[ctgy].enabled == true) {
      reasonNoted = "always";
    } else if (isTargetScheduledNow(ctgy, btsSettingConfig.schedules)) {
      reasonNoted = "schedule";
    }
    if (reasonNoted == null) {
      continue;
    }

    const domList = await loadCategoryList(ctgy);
    if (domList.length == 0) {
      continue;
    }
    appBlockRule.push(buildCategoryRule(ctgy, domList, RULE_ID_RANGES.CATEGORY + btsAppBlock, reasonNoted));
  }

  for (let a=0; a<btsSettingConfig.customSites.length; a++) {
    const buildSite = btsSettingConfig.customSites[a];
    const webSiteCtgry = buildSite.category || "custom";
    const ctgryFt = webSiteCtgry != "custom" && btsSettingConfig.categories[webSiteCtgry]?.enabled == true;
    
    let reasonNoted = null;
    if (buildSite.enabled == true || ctgryFt == true) {
      reasonNoted = "always";
    } else if (isTargetScheduledNow(buildSite.domain, btsSettingConfig.schedules)
              || (webSiteCtgry != "custom" && isTargetScheduledNow(webSiteCtgry, btsSettingConfig.schedules))) {
      reasonNoted = "schedule";
    }
    if (reasonNoted == null) {
      continue;
    }
    appBlockRule.push(buildCustomSiteRule(buildSite.domain, RULE_ID_RANGES.CUSTOM + a, reasonNoted, webSiteCtgry));
  }

/*
  const settingRule = {
    id: RULE_ID_RANGES.CATEGORY,
    priority: 1,
    action: { type: "redirect", redirect: { extensionPath: "/pages/blocked.html?c=social&r=always" }},
    condition: { requestDomains: ["reddit.com"], resourceTypes: ["main_frame"]}
  };
*/

  const usageBasedOnToday = await getUsageToday();

  for (let duration = 0; duration<btsSettingConfig.timeLimits.length; duration++) {
    const limEntAtmpts = btsSettingConfig.timeLimits[duration];
    const tmUsedSec = usageBasedOnToday[limEntAtmpts.target] || 0;

    if (tmUsedSec < limEntAtmpts.minutesPerDay * 60) {
      continue;
    }

    appBlockRule.push(buildCustomSiteRule(limEntAtmpts.target, RULE_ID_RANGES.TIME_LIMIT + duration, "limit"));
  }

  const presetRules = await chrome.declarativeNetRequest.getDynamicRules();
  const olderRuleId = presetRules.map(rule => rule.id);

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: olderRuleId,
    addRules: appBlockRule
  });
}
