// ---------------------------------------------------------------------
// LEARN FIRST: Walkthrough Step 6
//   - No Chrome APIs here, just plain JavaScript
//   - javascript.info: "Date and time" (getDay, getHours, getMinutes)
//   - MDN "String.prototype.split" and "Number()"
//   - Test cases: docs/WALKTHROUGH.md Step 6 and evaluation/data/schedule_cases.csv
// Full learning path: docs/LEARNING_RESOURCES.md
// ---------------------------------------------------------------------

import { getSettings } from "../shared/storage.js";

// Block scheduling: "is this target supposed to be blocked right now?"

function convTimeToMinutes(now) {
  const [hrs, mins] = now.split(":");
  const hrsSet = Number(hrs);
  const minsSet = Number(mins);
  return hrsSet * 60 + minsSet;
}

export function isWithinWindow(schedule, now = new Date()) {
  // TODO 1: return true if now's weekday is in schedule.days AND the current
  // time is between schedule.start and schedule.end ("HH:MM" strings).
  // Edge case to handle: windows that cross midnight, e.g. 22:00 -> 06:00.

  const todaysSetWindow = now.getDay();

  const currentTime = now.getHours() *60 + now.getMinutes();
  const startSchedule = convTimeToMinutes(schedule.start);
  const endSchedule = convTimeToMinutes(schedule.end);

  if (startSchedule < endSchedule) {
    if (!schedule.days.includes(todaysSetWindow)) { return false; }
    return (currentTime >= startSchedule) && currentTime < endSchedule;
  }
  if (currentTime >= startSchedule) { 
    return schedule.days.includes(todaysSetWindow);
  }
  if (currentTime < endSchedule) {
    const checkBeforeEndTime = (todaysSetWindow + 6) % 7;
    return schedule.days.includes(checkBeforeEndTime);
  }
  if (currentTime >= endSchedule) {
    return false;
  }
  
}

export function isTargetScheduledNow(target, schedules, now = new Date()) {
  // TODO 2: true if any schedule that lists this target is active now.
  for (const schedForBlockTime of schedules) {
    if (schedForBlockTime.targets.includes(target) && isWithinWindow(schedForBlockTime, now)) {
      return true;
    }
  }
  return false;
}

export async function evaluateSchedules() {
  // TODO 3: compare the set of currently scheduled targets with the set from
  // the last check (store it in chrome.storage.session). Return true if it
  // changed, so the service worker knows to rebuild rules.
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
}
