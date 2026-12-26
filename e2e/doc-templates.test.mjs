/**
 * TASK-026..031 in the real page: choose a default look in the settings, another one for a single
 * document, see both in the preview, and get the chosen look in the Word file. Headless and muted.
 * Usage: node --test e2e/doc-templates.test.mjs
 *   CONTRACTOR_BIN=<path>  test a built app instead of the source
 *   SHOTS_DIR=<folder>     also save screenshots
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = 16847;
const BASE = `http://127.0.0.1:${PORT}`;
const PID = 'looks-test';
const TEMP_DIR = join(tmpdir(), `contractor-looks-${Date.now()}`);
const BIN = process.env.CONTRACTOR_BIN;
const SHOTS = process.env.SHOTS_DIR;
let server;

const api = async (method, path, body) => (await fetch(BASE + path, {
  method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
})).json();

before(async () => {
  mkdirSync(TEMP_DIR, { recursive: true });
  server = spawn(BIN || process.execPath, BIN ? [] : [join(__dirname, '..', 'src', 'server.mjs')], {
    env: { ...process.env, PORT: String(PORT), CONTRACTOR_DATA_DIR: TEMP_DIR, ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', NO_OPEN: '1', BROWSER: 'true', DISPLAY: '' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(BASE + '/api/projects')).ok) return; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('server did not start');
});
after(() => { server?.kill(); rmSync(TEMP_DIR, { recursive: true, force: true }); });

describe('document looks in the page', () => {
  it('default in the settings, own look per document, preview and Word file agree', { timeout: 120000 }, async () => {
    await api('PUT', '/api/user-profile', { name: 'ספקית לדוגמה', title: 'עיצוב ופיתוח', email: 'hello@example.com', setupComplete: true });
    await api('POST', '/api/projects', { name: PID });
    const formState = {
      docType: 'quote', clientName: 'לקוחה לדוגמה', clientCompany: 'חברה לדוגמה', projectDescription: 'אתר תדמית לסטודיו',
      serviceDetails: '• עיצוב של חמישה עמודים\n• התאמה לנייד', pricingItems: [{ desc: 'עיצוב', qty: 1, price: 4000 }, { desc: 'פיתוח', qty: 1, price: 6000 }],
      paymentStructure: 'two', timeline: 'ארבעה שבועות מהאישור.', notes: 'ההצעה בתוקף ל-30 יום.',
    };
    await api('PUT', `/api/projects/${PID}/form`, { docType: 'quote', formState });
    await api('PUT', `/api/projects/${PID}/form`, { docType: 'contract', formState: { ...formState, docType: 'contract' } });

    const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: SHOTS ? 2 : 1 });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.route(/\/api\/(recommend|chat|generate-(?!document)|analyze|ai|llm|extract|review)/, r => r.abort());
      const shot = async (name, opts) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), ...opts }); };
      const open = async (docType) => {
        await page.evaluate(([projectId, type]) => window._navigate('document', { projectId, docType: type }), [PID, docType]);
        await page.waitForTimeout(1200);
      };
      const look = () => page.frameLocator('#docPreviewFrame').locator('.doc-preview').getAttribute('data-doc-template');
      const select = page.locator('#docLookSelect');

      await page.goto(BASE + '/', { waitUntil: 'networkidle' });
      await page.evaluate(() => window._docLooks.ready);
      await open('quote');
      assert.equal(await select.locator('option').count(), 6);
      assert.equal(await select.locator('option').first().textContent(), 'לפי ההגדרות (סטנדרטי)');

      // Settings: choose a default and preview it before saving
      await page.evaluate(() => window.openSettings());
      await page.click('[data-settings-tab="form"]');
      assert.equal(await page.locator('#docLookOptions input').count(), 5);
      assert.equal(await page.locator('#docLookOptions input:checked').getAttribute('value'), 'standard');
      await page.locator('.doc-look-option', { hasText: 'מקצועי' }).click();
      await page.waitForTimeout(300);
      await shot('settings');
      await page.click('#docLookPreviewBtn');
      assert.equal(await look(), 'professional');
      await page.waitForTimeout(500);
      await shot('preview-from-settings');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#docPreviewOverlay').isVisible(), false);
      assert.equal(await page.locator('#settingsOverlay').isVisible(), true, 'closing the preview keeps the settings open');
      await page.click('#profileSaveBtn');
      await page.waitForTimeout(800);
      assert.equal((await api('GET', '/api/user-profile')).docTemplate, 'professional');
      if (await page.locator('#settingsOverlay').isVisible()) await page.click('#settingsCloseBtn');
      assert.equal(await select.locator('option').first().textContent(), 'לפי ההגדרות (מקצועי)');

      // This quote gets its own look; the contract keeps following the settings
      await select.selectOption('legal');
      await page.waitForTimeout(300);
      await select.scrollIntoViewIfNeeded();
      await shot('form');
      await page.waitForTimeout(3000);
      await open('contract');
      assert.equal(await select.inputValue(), '', 'the choice must not follow to another document');
      await page.click('#togglePreview');
      assert.equal(await look(), 'professional');
      await page.click('#docPreviewClose');
      await open('quote');
      assert.equal(await select.inputValue(), 'legal');

      await page.reload({ waitUntil: 'networkidle' });
      await page.evaluate(() => window._docLooks.ready);
      await open('quote');
      assert.equal(await select.inputValue(), 'legal', 'the choice survives a reload');
      await page.click('#togglePreview');
      assert.equal(await look(), 'legal');
      await page.keyboard.press('Escape');

      // The Word file is asked for with the look chosen for this document
      const [request, response] = await Promise.all([
        page.waitForRequest(r => r.url().endsWith('/api/generate-document')),
        page.waitForResponse(r => r.url().endsWith('/api/generate-document')),
        page.click('#generateBtn'),
      ]);
      assert.equal(request.postDataJSON().docTemplate, 'legal');
      assert.equal(response.status(), 200);

      if (SHOTS) {
        for (const { key } of (await api('GET', '/api/doc-templates')).templates) {
          const html = await (await fetch(BASE + '/api/preview-document', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ formState, docTemplate: key }),
          })).text();
          const sheet = await browser.newPage({ viewport: { width: 860, height: 1180 }, deviceScaleFactor: 2 });
          await sheet.setContent(html, { waitUntil: 'networkidle' });
          await sheet.screenshot({ path: join(SHOTS, `look-${key}.png`), fullPage: true });
          await sheet.close();
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate(() => window.openSettings());
        await page.click('[data-settings-tab="form"]');
        await page.waitForTimeout(300);
        await shot('settings-phone');
      }
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
});
