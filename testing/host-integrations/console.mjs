import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { Hexagon } from '../../sdk/typescript/dist/index.js';
const { base, token } = JSON.parse(readFileSync(process.argv[2]));
const client = new Hexagon(base, token);
const { chromium } = createRequire(import.meta.url)(process.env.HEXAGON_RUNNER_BROWSER);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const locale of ['en', 'zh-CN']) {
    const job = await client.track('qa', randomUUID());
    const op = job.operation('run_checks');
    await op.request('patch_42');
    const page = await browser.newPage({
      locale,
      viewport: { width: locale === 'en' ? 1320 : 390, height: 900 },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(6500);
    await page.addInitScript((locale) => {
      localStorage.setItem('hexagon.console.locale', locale);
      localStorage.setItem('hexagon.console.theme', locale === 'en' ? 'light' : 'dark');
    }, locale);
    await page.goto(base + '/console/#runners');
    await page
      .locator('#api-token')
      .waitFor({ state: 'visible' })
      .catch(() => {
        throw new Error('Login unavailable ' + errors.join(';'));
      });
    await page
      .locator('#api-token')
      .fill(token, { timeout: 2000 })
      .catch(() => {
        throw new Error('Login failed');
      });
    await page.locator('#login-form button[type=submit]').click();
    await page.locator('.runner-screen form input').fill(job.id);
    await page.locator('.runner-screen form input').press('Enter');
    const allow = page.locator('[data-runner-action="allow_step_run_checks"]');
    await allow.waitFor();
    const text = await page.locator('.runner-screen').innerText();
    assert.doesNotMatch(text, /ui\.runner_|undefined/);
    assert.ok(text.includes(locale === 'en' ? 'Needs approval' : '\u5f85\u5ba1\u6279'));
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= window.innerWidth &&
          [...document.querySelectorAll('.runner-section')].every((n) => n.scrollWidth <= n.clientWidth + 1),
      ),
    );
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '/' + locale + '.png' });
    await allow.press('Enter');
    await page.locator('#confirm-accept').click();
    await allow.waitFor({ state: 'detached' });
    assert.equal((await op.read()).state, 'approved');
    await page.locator('[data-runner-action="block_step_run_checks"]').click();
    await page.locator('#confirm-accept').click();
    await page.locator('[data-runner-action="block_step_run_checks"]').waitFor({ state: 'detached' });
    assert.equal((await op.read()).state, 'denied');
    await job.finish('failed');
    assert.deepEqual(errors, []);
    await page.close();
    console.log(locale, 'inspect, approve, revoke, responsive layout passed');
  }
} finally {
  await browser.close();
}
