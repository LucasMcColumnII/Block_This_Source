# BlockThisSource!

BlockThisSource! is a Chrome (Manifest V3) extension aimed to block distracting and harmful websites
based on category, with schedules, daily limits, Strict Mode, and a warning screen that logs every attempt for evaluation.

## Loading Instructions

1. Visit https://github.com/LucasMcColumnII/Block_This_Source.git, and download ZIP file by clicking on the "<>Code" dropdown button
2. Extract the ZIP file
3. Enter `chrome://extensions` on the Chrome adjustment browser (Brave, Chrome, Opera, etc.), and turn on Developer Mode
4. Once Developer Mode is on, click Load unpacked → choose subdirectory Block_This_Source-main from inside of the main folder Block_This_Source-main.
5. Finally, click the toolbar icon for the popup; "Open dashboard" opens the full settings window.

WARNING: Until Step 3 is completed, the UI will display but it doesn't save the information.


## Architectural Design of the Chrome MV3 Extension

![alt text](BlockThisSource_Architecture.png)

```
popup / dashboard ──saveSettings()──▶ chrome.storage ──onChanged──▶ service worker
                                                                        │
                                                            rebuildAllRules()
                                                                        ▼
user opens a blocked site ──▶ declarativeNetRequest ──redirect──▶ blocked.html
                                                                        │
                                                                 logAttempt()
                                                                        ▼
                                        Overview page / CSV export ──▶ Python
```
