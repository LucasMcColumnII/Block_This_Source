// Central place for names that several files share.
// If you rename a category or storage key, change it here only.

export const CATEGORIES = ["social", "adult", "gambling", "games"];

export const CATEGORY_LABELS = {
  social: "Social media",
  adult: "Adult content",
  gambling: "Gambling",
  games: "Video games",
};

export const STORAGE_KEYS = {
  SETTINGS: "settings",     // user choices (see DEFAULT_SETTINGS in storage.js)
  ATTEMPTS: "attempts",     // log of blocked-page visits, for your evaluation
  USAGE: "usage",           // seconds spent per domain per day
};

export const ALARMS = {
  SCHEDULE_CHECK: "schedule-check", // re-evaluate schedules every minute
  DAILY_RESET: "daily-reset",       // clear daily usage counters at midnight
  STRICT_EXPIRY: "strict-expiry",   // end Strict Mode when its timer runs out
  STRICT_UNLOCK: "strict-unlock",   // early unlock after the unlock wait
};

// declarativeNetRequest rule IDs must be unique integers.
// Reserving ranges keeps category rules and custom-site rules from colliding.
export const RULE_ID_RANGES = {
  CATEGORY: 1,       // 1–99
  CUSTOM: 100,       // 100–4999
  TIME_LIMIT: 5000,  // 5000+
};
