/**
 * TASK-046 regression: switching documents inside a project must never mix their contents.
 * Seeds a quote, a contract and a CV with distinct text, switches between them (slow, fast, with an
 * unsaved edit, after a reload) and checks the form on screen, the hidden fields and the saved copies.
 * Headless and muted; every AI route is blocked, so no model is ever called.
 * Usage: node --test e2e/doc-switch-isolation.test.mjs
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
const PORT = 16846;
const BASE = `http://127.0.0.1:${PORT}`;
const PID = 'isolation-test';
const TEMP_DIR = join(tmpdir(), `contractor-docswitch-${Date.now()}`);
let server;

const SEED = {
  quote: { docType: 'quote', clientName: 'QUOTE_CLIENT', projectDescription: 'QUOTE_DESC_ALPHA', serviceDetails: 'QUOTE_SERVICE',
    pricingItems: [{ desc: 'QUOTE_ITEM', qty: 1, price: 1000 }], timeline: 'QUOTE_TIMELINE', notes: 'QUOTE_NOTES' },
  contract: { docType: 'contract', clientName: 'CONTRACT_CLIENT', projectDescription: 'CONTRACT_DESC_BETA', serviceDetails: 'CONTRACT_SERVICE',
    pricingItems: [{ desc: 'CONTRACT_ITEM', qty: 2, price: 500 }], timeline: '', notes: '' },
  cv: { docType: 'cv', clientName: 'CV_PERSON', projectDescription: 'CV_HEADLINE', serviceDetails: 'CV_PROFILE',
    cvData: { fullName: 'CV_PERSON', headline: 'CV_HEADLINE', profile: 'CV_PROFILE', skills: ['CV_SKILL'] }, pricingItems: [], timeline: '', notes: '' },
};
const TOKEN = { quote: 'QUOTE_', contract: 'CONTRACT_', cv: 'CV_' };

async function api(method, path, body) {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}
async function seed() {
  await api('DELETE', '/api/projects/' + PID).catch(() => {});
  await api('PUT', '/api/user-profile', { setupComplete: true });
  await api('POST', '/api/projects', { name: PID });
  for (const t of ['contract', 'cv', 'quote']) await api('PUT', `/api/projects/${PID}/form`, { docType: t, formState: SEED[t] });
}

const results = [];
async function check(page, label, expected) {
  await page.waitForTimeout(400);
  const s = await page.evaluate(() => {
    const f = document.getElementById('docForm');
    const vis = el => !!(el.offsetParent || el.getClientRects().length);
    const fields = [...f.querySelectorAll('input[type=text],input:not([type]),textarea')].map(el => ({ v: el.value, vis: vis(el), n: el.name || el.dataset.cvField || el.dataset.cvSection || el.className }));
    return {
      select: f.querySelector('[name="docType"]').value,
      activeGlobal: window._activeDocType,
      chip: [...document.querySelectorAll('.nav-doc-btn.active')].map(b => b.dataset.doctype).join(','),
      intro: document.getElementById('formIntroTitle')?.textContent,
      fields,
    };
  });
  const others = Object.keys(TOKEN).filter(t => t !== expected).map(t => TOKEN[t]);
  const visLeak = s.fields.filter(x => x.vis && others.some(o => x.v.includes(o))).map(x => `${x.n}=${x.v}`);
  const hidLeak = s.fields.filter(x => !x.vis && others.some(o => x.v.includes(o))).map(x => `${x.n}=${x.v}`);
  const hasOwn = s.fields.some(x => x.vis && x.v.includes(TOKEN[expected]));
  const ok = s.select === expected && s.chip === expected && s.activeGlobal === expected && !visLeak.length && !hidLeak.length && hasOwn;
  results.push({ label, expected, ok, select: s.select, chip: s.chip, active: s.activeGlobal, hasOwnContent: hasOwn, visibleLeak: visLeak, hiddenLeak: hidLeak });
}

async function serverStates(label) {
  const p = await api('GET', '/api/projects/' + PID);
  const bad = [];
  for (const [t, st] of Object.entries(p.formStates || {})) {
    if (!st || !TOKEN[t]) continue;
    const blob = JSON.stringify(st);
    for (const o of Object.keys(TOKEN).filter(x => x !== t)) if (blob.includes(TOKEN[o])) bad.push(`${t} slot contains ${TOKEN[o]}*`);
    if (!blob.includes(TOKEN[t])) bad.push(`${t} slot lost its own content`);
  }
  results.push({ label: 'SERVER ' + label, ok: !bad.length, problems: bad });
}


before(async () => {
  mkdirSync(TEMP_DIR, { recursive: true });
  server = spawn(process.execPath, [join(__dirname, '..', 'src', 'server.mjs')], {
    env: { ...process.env, PORT: String(PORT), CONTRACTOR_DATA_DIR: TEMP_DIR, ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(BASE + '/api/projects')).ok) return; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('server did not start');
});
after(() => { server?.kill(); rmSync(TEMP_DIR, { recursive: true, force: true }); });

describe('TASK-046 document switching isolation', () => {
  it('each document shows and saves only its own content', { timeout: 120000 }, async () => {

    await seed();
    const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
    const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    // Never let the page reach any LLM-backed endpoint.
    await page.route(/\/api\/(recommend|chat|generate|analyze|ai|llm|extract|review)/, r => r.abort());
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.evaluate(pid => window._navigate('document', { projectId: pid, docType: 'quote' }), PID);
    await page.waitForTimeout(1500);
    await page.evaluate(pid => window._switchProject(pid), PID);
    await page.waitForTimeout(800);
    await page.evaluate(() => window._navigate('document', { projectId: 'isolation-test', docType: 'quote' }));
    await page.waitForTimeout(800);
    const click = t => page.click(`.nav-doc-btn[data-doctype="${t}"]`);
  
    await check(page, '0 initial load', 'quote');
    // A: slow switching in several orders
    for (const [i, t] of ['contract', 'cv', 'quote', 'cv', 'contract', 'quote'].entries()) { await click(t); await page.waitForTimeout(500); await check(page, `A${i + 1} slow -> ${t}`, t); }
    await page.waitForTimeout(1500);
    await serverStates('after slow switching');
  
    // B: fast switching (no waits between clicks)
    for (const t of ['contract', 'cv', 'quote', 'contract', 'cv']) await click(t);
    await check(page, 'B fast x5 ending on cv', 'cv');
    for (const t of ['quote', 'contract', 'quote', 'cv', 'contract']) await click(t);
    await check(page, 'B fast x5 ending on contract', 'contract');
  
    // C: edit unsaved field then switch away and back
    await click('quote'); await page.waitForTimeout(400);
    await page.fill('#docForm [name="notes"]', 'QUOTE_UNSAVED_EDIT');
    await click('contract');
    await check(page, 'C edited quote notes (unsaved) -> contract', 'contract');
    await click('quote');
    const back = await page.inputValue('#docForm [name="notes"]');
    results.push({ label: 'C back to quote keeps unsaved edit', ok: back === 'QUOTE_UNSAVED_EDIT', notes: back });
    await page.waitForTimeout(1500);
    await serverStates('after edit+switch');
  
    // D: reload page and re-check each document from server state
    await page.reload({ waitUntil: 'networkidle' });
    await page.evaluate(pid => window._navigate('document', { projectId: pid, docType: 'quote' }), PID);
    await page.waitForTimeout(1200);
    for (const t of ['contract', 'cv', 'quote']) { await click(t); await check(page, `D after reload -> ${t}`, t); }
    await page.waitForTimeout(1500);
    await serverStates('after reload switching');
  
    // E: a document type the project does not have (or the list does not offer) must not touch the open document
    for (const t of await page.$$eval('.nav-doc-btn', bs => [...new Set(bs.map(b => b.dataset.doctype))])) {
      if (TOKEN[t]) continue;
      await click(t); await page.waitForTimeout(400); await click('quote');
      await check(page, `E ${t} and back -> quote`, 'quote');
    }
    const kept = await page.evaluate(() => { window._setDocType('no-such-type'); return document.querySelector('#docForm [name="docType"]').value; });
    results.push({ label: 'E unknown type keeps the open document', ok: kept === 'quote', select: kept });
    await page.waitForTimeout(1500);
    await serverStates('after unknown types');

    await browser.close();
    const fails = results.filter(r => !r.ok);
    assert.deepEqual(fails, [], JSON.stringify(fails));
  });
});
