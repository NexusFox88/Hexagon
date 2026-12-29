// Run only against the disposable tenant created by runner-native.ts.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export async function exercise({ base, token, python, client }) {
  const { chromium } = createRequire(import.meta.url)(process.env.HEXAGON_RUNNER_BROWSER);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const root = await realpath(await mkdtemp(join(tmpdir(), 'runner-browser-')));
  const mobile = process.env.HEXAGON_RUNNER_MOBILE === '1' || process.platform === 'win32';
  const locale = mobile ? 'zh-CN' : 'en';
  const shop = join(root, 'example');
  const state = join(shop, 'private-device');
  const runPython = (args, input = '') =>
    new Promise((accept, reject) => {
      const child = spawn(python, args, {
        stdio: ['pipe', 'ignore', 'inherit'],
        timeout: 35000,
        env: {
          ...process.env,
          PYTHONDONTWRITEBYTECODE: '1',
          PYTHONPATH: process.env.HEXAGON_TEST_PYTHON_PATH || resolve('sdk/python'),
          NO_PROXY: '127.0.0.1',
          no_proxy: '127.0.0.1',
        },
      });
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? accept() : reject(Error('Runner CLI exit ' + code))));
      child.stdin.end(input);
    });
  const cli = (...args) => ['-m', 'hexagon.runner', '--state', state, ...args];
  const tick = () => runPython(cli('once'));
  let device;
  try {
    await runPython(['examples/external-runs/review_shop.py', shop]);
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 940 },
      locale,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(17000);
    // Keep invitation codes isolated from the workstation's system clipboard.
    await page.addInitScript(
      ({ locale, mobile }) => {
        if (location.protocol !== 'http:') return;
        localStorage.setItem('hexagon.console.locale', locale);
        localStorage.setItem('hexagon.console.theme', mobile ? 'dark' : 'light');
        let clipboard = '';
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: async (t) => {
              clipboard = t;
            },
            readText: async () => clipboard,
          },
        });
      },
      { locale, mobile },
    );
    const open = async (path) => {
      await page.goto(path);
      await page.locator('#api-token').fill(token);
      await page.locator('#login-form button[type=submit]').click();
      await page.locator('.runner-screen').waitFor();
    };
    const action = (k) => page.locator('[data-runner-action="' + k + '"]').first();
    async function decide(k) {
      await action(k).click();
      const pending = page.waitForResponse(
        (r) => r.request().method() === 'POST' && r.url().includes('/actions/'),
      );
      await page.locator('#confirm-accept').click();
      assert((await pending).ok(), k + ' failed');
      await action(k).waitFor({ state: 'detached' });
    }
    await open(base + '/console/#runners');
    await action('pair').click();
    await page.keyboard.press('Escape');
    assert(await action('pair').evaluate((el) => el === document.activeElement));
    await action('pair').click();
    await page.locator('#runner-entry').fill('delivery-shop');
    await action('generate').click();
    await action('copy_code').click();
    const secret = await page.evaluate(() => navigator.clipboard.readText());
    if (!secret.startsWith('hxi_')) throw Error('No pairing code');
    await runPython(
      cli(
        'pair',
        '--server',
        base,
        '--config',
        join(shop, 'tasks.json'),
        '--allow-workspace',
        'delivery-shop',
      ),
      secret + '\n',
    );
    device = (await client.listRunners()).runners.find((r) => r.status === 'online')?.id;
    assert(device);
    await action('done').click();
    await action('start').click();
    await page.locator('#runner-dialog button[type=submit]').click();
    await page.waitForURL('**/#runners?run=*');
    const route = page.url(),
      id = route.split('?run=')[1];
    await action('cancel').waitFor();
    await tick();
    await action('approve').waitFor();
    const first = (await client.runnerActions(id)).actions[0];
    assert(first.review.diff.includes('total > 500'));
    await decide('approve');
    await page.goto('about:blank');
    await tick();
    await open(route);
    await action('repair').waitFor();
    assert.equal((await client.runnerActions(id)).actions[0].receipt.tests.failed, 1);
    await decide('repair');
    await tick();
    await tick();
    await action('approve').waitFor();
    const fixed = (await client.runnerActions(id)).actions.at(-1);
    assert.notEqual(fixed.proposal.revision, first.proposal.revision);
    assert((await page.locator('.runner-diff').textContent()).includes('total >= 500'));
    assert(await page.locator('#content').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    const downloaded = page.waitForEvent('download');
    await action('download').click();
    const bytes = await readFile(await (await downloaded).path());
    assert.equal(createHash('sha256').update(bytes).digest('hex'), fixed.proposal.patch);
    await decide('approve');
    await tick();
    await decide('commit');
    await tick();
    const choice = mobile ? 'undo' : 'push';
    await decide(choice);
    await page.goto('about:blank');
    await tick();
    await open(route);
    const { actions } = await client.runnerActions(id);
    assert.deepEqual(
      actions.map((a) => a.operation),
      ['check', 'repair', 'check', 'commit', choice],
    );
    assert.deepEqual(actions[2].receipt.tests, { total: 3, failed: 0, skipped: 0 });
    assert.equal(actions.at(-1).state, 'succeeded');
    assert.equal((await client.externalRun(id)).state, 'completed');
    assert.equal(await action('push').count(), 0);
    await page.evaluate(() => {
      location.hash = '#runners';
    });
    const revoked = page.waitForResponse((r) => r.url().endsWith('/revoke'));
    await action('revoke').click();
    await page.locator('#confirm-accept').click();
    assert((await revoked).ok());
    assert.equal((await client.listRunners()).runners.find((r) => r.id === device)?.status, 'revoked');
    assert.deepEqual(errors, []);
    console.log(
      'PASS Chrome',
      locale,
      'pair, dispatch, close viewer, recover, repair, download exact diff, approve, commit,',
      choice,
      'and revoke',
    );
  } finally {
    await browser.close();
    if (device) await client.revokeRunner(device);
    await rm(root, { recursive: true, force: true });
  }
}
