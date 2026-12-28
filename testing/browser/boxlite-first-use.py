"""Run against an isolated Hexagon workspace. Requires Python Playwright.

The layout checks make no model calls. The opt-in run checks the built-in
sample with one selected loopback model. Do not target a shared workspace.
"""
import argparse
import json
import re
import time
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def inspect_layout(browser, base, folder, width, locale, theme):
    tab = browser.new_page(viewport={"width": width, "height": 860}, locale=locale, color_scheme=theme)
    errors = []
    tab.on("pageerror", lambda err: errors.append(type(err).__name__))
    tab.goto(base + "/console/#sessions?local=1")
    tab.wait_for_selector(".local-tabs")
    expect(tab.locator(".local-plain")).to_be_enabled(timeout=10000)
    assert tab.locator(".local-start button.primary").is_disabled()
    assert not tab.locator("select,dialog,input[type=file]").count()
    assert tab.locator(".local-start").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    assert tab.locator("html").get_attribute("lang") == locale
    if folder:
        tab.screenshot(path=folder / f"local-{width}-{locale}-{theme}.png")
    tabs = tab.locator(".local-tabs button")
    tabs.last.focus()
    tab.keyboard.press("Enter")
    tab.locator("#local-filename").fill("secret.py")
    tab.locator("#local-source").fill("password = 'fixture'")
    tab.locator(".local-import button").first.click()
    assert tab.locator(".local-import [role=alert]").text_content()
    assert tab.locator(".local-start button.primary").is_disabled()
    tab.locator("#local-filename").fill("sample.py")
    tab.locator("#local-source").fill("print(1)")
    tab.locator(".local-import button").first.click()
    assert tab.locator(".local-files summary").inner_text() == "sample.py"
    tab.locator(".local-files button").first.click()
    assert not tab.locator(".local-files summary").count()
    tab.locator(".local-import").evaluate("""node=>{
      const dt=new DataTransfer();
      dt.items.add(new File(['export const x=1;'],'notes.js'));
      node.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
    }""")
    tab.locator(".local-files summary").wait_for()
    assert tab.locator(".local-files summary").inner_text() == "notes.js"
    assert tab.locator(".local-start").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    tab.locator("#local-model [role=combobox]").click()
    tab.keyboard.press("Escape")
    assert tab.locator("#local-model [role=combobox]").get_attribute("aria-expanded") == "false"
    tab.locator("#local-context").fill("Keep this input")
    tab.locator("#refresh").click()
    tab.wait_for_timeout(700)
    assert tab.locator("#local-context").input_value() == "Keep this input"
    assert tab.locator(".local-files summary").inner_text() == "notes.js"
    assert not tab.locator("#local-access").is_checked()
    tab.locator(".local-start a[href*='all=1']").click()
    tab.wait_for_selector("#local-entry")
    assert not tab.locator(".local-start").count()
    assert not errors, errors
    tab.close()
    print(f"Layout and input checks passed at {width}px, {locale}, {theme}", flush=True)


def run_sample(browser, base, args):
    tab = browser.new_page(viewport={"width": 1320, "height": 880}, locale="en")
    errors, submissions = [], []
    tab.on("pageerror", lambda err: errors.append(type(err).__name__))
    started = time.monotonic()

    def observe(route):
        if route.request.method != "POST":
            return route.continue_()
        response = route.fetch()
        submissions.append(response.status)
        if args.drop_ack:
            return route.abort()
        return route.fulfill(response=response)

    tab.route("**/v1/sessions/*/runs", observe)
    tab.goto(base + ("/console/" if args.fresh_start else "/console/#sessions?local=1"))
    tab.wait_for_selector(".local-tabs")
    expect(tab.locator(".local-plain")).to_be_enabled(timeout=10000)
    tab.locator(".local-plain").click()
    expect(tab.locator(".local-plain")).to_be_enabled(timeout=10000)
    tab.locator("#local-model [role=combobox]").click()
    value = f"Local \u00b7 {args.run_local_model} \u00b7 {args.port}"
    match = tab.locator("#local-model .select-option-label").filter(has_text=re.compile("^" + re.escape(value) + "$"))
    if match.count() != 1:
        raise RuntimeError("Expected one matching loopback model")
    match.click()
    assert tab.locator("#local-model .select-trigger").inner_text().strip().startswith("Local")
    tab.locator("#local-access").check()
    tab.locator(".local-start button.primary").click()
    tab.wait_for_selector(".local-start h3", timeout=80000)
    tab.get_by_text("Task accepted", exact=True).wait_for(timeout=90000)
    tab.reload()
    tab.wait_for_selector(".local-start>button:visible", timeout=600000)
    elapsed = time.monotonic() - started
    receipts = tab.evaluate("""()=>JSON.parse(localStorage[Object.keys(localStorage)
        .find(k=>k.startsWith("hexagon.local.tasks.v1:"))])""")
    assert len(receipts) == 1
    if args.evidence:
        (args.evidence / "receipt.json").write_text(json.dumps(receipts))
        tab.screenshot(path=args.evidence / "review.png")
    try:
        assert submissions == [202], submissions
        assert tab.locator(".local-report").count() == 1, "Inspect the original run in Sessions"
        actual = tab.locator(".local-measurements tbody tr")
        expect(actual).to_have_count(3)
        for index, values in enumerate([["4,999", "5,498", "5,498", "Pass"],
                                        ["5,000", "5,000", "5,499", "Fail"],
                                        ["5,001", "5,001", "5,001", "Pass"]]):
            assert actual.nth(index).locator("td").all_text_contents() == values
        expect(tab.locator(".local-pane pre").filter(has_text=re.compile(r"^subtotal >= 5000$")).first).to_be_visible()
        with tab.expect_download() as download:
            tab.locator(".local-result button.primary").click()
        report = Path(download.value.path()).read_text()
        if args.evidence:
            download.value.save_as(args.evidence / "review.md")
        assert "shipping.js" in report and re.search(r"5[,.]?000|50(?:\.00)?", report)
        assert not errors, errors
        verified = time.monotonic()
        if args.fresh_start:
            print(f"Public installer to verified report: {verified - args.fresh_start:.2f}s (model ready)", flush=True)
        elif args.sample_only:
            print(f"Warm review to verified report: {verified - started:.2f}s", flush=True)
    finally:
        release = tab.get_by_text("Close session and remove VM", exact=True)
        if release.is_visible():
            release.click()
            tab.locator("#confirm-accept").click()
            tab.get_by_text("VM removed", exact=False).wait_for(timeout=90000)
    tab.reload()
    tab.wait_for_selector(".local-report")
    tab.get_by_text("VM removed", exact=False).wait_for()
    with tab.expect_download() as after_close:
        tab.locator(".local-result button.primary").click()
    assert Path(after_close.value.path()).read_bytes() == Path(download.value.path()).read_bytes()
    print(f"VM removal and second download: {time.monotonic() - verified:.2f}s", flush=True)
    assert submissions == [202]
    print(f"Verified review, one submission, closure and readback. Browser to report {elapsed:.2f}s")
    tab.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True)
    parser.add_argument("--channel")
    parser.add_argument("--evidence", type=Path)
    parser.add_argument("--run-local-model")
    parser.add_argument("--port", type=int, choices=[11434, 1234], default=11434)
    parser.add_argument("--drop-ack", action="store_true")
    parser.add_argument("--sample-only", action="store_true", help="Time a review without running layout checks")
    parser.add_argument("--fresh-start", type=float, help="Installer start on this host (monotonic seconds). Open the default route first.")
    options = parser.parse_args()
    if options.sample_only and not options.run_local_model:
        parser.error("--sample-only requires --run-local-model")
    parsed = urlsplit(options.base)
    if (parsed.scheme != "http" or parsed.hostname != "127.0.0.1" or not parsed.port or
            parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment):
        parser.error("Use the launcher origin, for example http://127.0.0.1:8787")
    if options.evidence:
        options.evidence.mkdir(parents=True, mode=0o700, exist_ok=False)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=options.channel, headless=True)
        if (options.fresh_start or options.sample_only) and options.run_local_model:
            run_sample(browser, options.base, options)
        if options.sample_only:
            browser.close()
            raise SystemExit(0)
        for size, language, mode in [(1280, "en", "light"), (390, "zh-CN", "dark"),
                                     (390, "en", "light"), (1280, "zh-CN", "dark")]:
            inspect_layout(browser, options.base, options.evidence, size, language, mode)
        if options.run_local_model and not options.fresh_start:
            run_sample(browser, options.base, options)
        browser.close()
