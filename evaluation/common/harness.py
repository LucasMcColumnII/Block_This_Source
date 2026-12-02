"""
Shared test harness: launches Chromium with BlockThisSource! loaded and gives
you helpers to configure it. Every evaluation script imports from here.

This file is complete. You shouldn't need to change it.
"""
import time
from contextlib import contextmanager
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright

EXTENSION_DIR = Path(__file__).resolve().parents[2]   # the folder with manifest.json
RESULTS_DIR = Path(__file__).resolve().parents[1] / "results"
DATA_DIR = Path(__file__).resolve().parents[1] / "data"
RESULTS_DIR.mkdir(exist_ok=True)


@contextmanager
def launch(with_extension=True, headless=True):
    """
    Opens a fresh browser profile. Yields a Session.

    Uses Playwright's bundled Chromium: recent Google Chrome builds no longer
    accept --load-extension, but Playwright's Chromium does.
    Extensions need the "new" headless mode, which channel="chromium" gives you.
    """
    args = []
    if with_extension:
        args = [f"--disable-extensions-except={EXTENSION_DIR}", f"--load-extension={EXTENSION_DIR}"]
    with sync_playwright() as p, tempfile.TemporaryDirectory() as profile:
        context = p.chromium.launch_persistent_context(
            profile, channel="chromium", headless=headless, args=args,
        )
        try:
            yield Session(context, with_extension)
        finally:
            context.close()


class Session:
    def __init__(self, context, with_extension):
        self.context = context
        self.worker = None
        self.extension_id = None
        if with_extension:
            self.worker = context.service_workers[0] if context.service_workers \
                else context.wait_for_event("serviceworker", timeout=15_000)
            self.extension_id = self.worker.url.split("/")[2]

    # ---------- pages ----------

    def ext_url(self, path):
        """chrome-extension://<id>/<path>"""
        return f"chrome-extension://{self.extension_id}/{path.lstrip('/')}"

    def new_page(self, width=1280, height=800):
        page = self.context.new_page()
        page.set_viewport_size({"width": width, "height": height})
        return page

    def is_blocked(self, page):
        """True if the page ended up on the warning screen."""
        return page.url.startswith(self.ext_url("pages/blocked.html"))

    # ---------- storage & rules ----------
    # These run on a hidden extension page rather than in the service worker,
    # because the worker can be asleep or restarting between calls.

    def _ext_page(self):
        page = getattr(self, "_module_page", None)
        if page is None or page.is_closed():
            page = self.context.new_page()
            page.goto(self.ext_url("pages/theme.css"))  # any extension URL gives the right origin
            self._module_page = page
        return page

    def set_settings(self, settings):
        """Replace the extension's settings (bypasses Strict Mode, for testing only)."""
        self._ext_page().evaluate("s => chrome.storage.local.set({ settings: s })", settings)

    def get_storage(self):
        return self._ext_page().evaluate("() => chrome.storage.local.get(null)")

    def clear_storage(self):
        self._ext_page().evaluate("() => chrome.storage.local.clear()")

    def dynamic_rules(self):
        return self._ext_page().evaluate("() => chrome.declarativeNetRequest.getDynamicRules()")

    def wait_for_rules(self, expect_at_least=1, timeout_s=10):
        """
        Settings changes rebuild rules asynchronously. Call this after
        set_settings() before visiting sites. Returns seconds waited.
        """
        start = time.perf_counter()
        while time.perf_counter() - start < timeout_s:
            if len(self.dynamic_rules()) >= expect_at_least:
                return time.perf_counter() - start
            time.sleep(0.05)
        raise TimeoutError(
            f"No dynamic rules after {timeout_s}s. Is rebuildAllRules() implemented "
            "and called from the storage.onChanged listener?")

    # ---------- calling your extension's functions directly ----------

    def call_module(self, module_path, function_name, *args):
        """
        Runs one exported function from your extension code and returns its result.
        Example: session.call_module("background/scheduler.js", "isWithinWindow", schedule, "2026-10-09T02:00")

        How it works: service workers can't use dynamic import(), so this
        imports the module on an extension page instead. Strings that look like
        dates ("2026-10-09T02:00") are passed through unchanged; convert them
        with new Date(...) inside your function, or pass Date-compatible values.
        """
        return self._ext_page().evaluate(
            """async ([path, name, args]) => {
                const mod = await import(chrome.runtime.getURL(path));
                const revive = (v) => (typeof v === "string" && /^\\d{4}-\\d{2}-\\d{2}T/.test(v)) ? new Date(v) : v;
                return await mod[name](...args.map(revive));
            }""",
            [module_path, function_name, list(args)],
        )


def settings_with(**overrides):
    """
    A clean settings object (matches DEFAULT_SETTINGS in shared/storage.js)
    with your changes applied. Example:
        settings_with(categories={"social": {"enabled": True}})
    """
    base = {
        "categories": {c: {"enabled": False} for c in ["social", "adult", "gambling", "games"]},
        "customSites": [],
        "schedules": [],
        "timeLimits": [],
        "strictMode": {"active": False, "until": None, "unlockDelayMinutes": 10},
        "warning": {"showNotification": False, "pauseSeconds": 0},
    }
    for key, value in overrides.items():
        if isinstance(value, dict) and isinstance(base.get(key), dict):
            base[key] = {**base[key], **value}
        else:
            base[key] = value
    return base
