import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mammoth from 'mammoth';
import { startTestServer } from './helpers/test-server.mjs';

const JSZip = createRequire(createRequire(import.meta.url).resolve('mammoth'))('jszip');

// 1x1 PNG, only to recognise the uploaded file inside the document
const LOGO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const OWN_CLAUSE = 'סעיף אישי שקיים רק במאגר של המשתמש';

describe('generated document uses the user\'s own data', () => {
  let home, dataDir, server;

  before(async () => {
    // The packaged app keeps its data in a hidden folder (~/.contractor)
    home = mkdtempSync(join(tmpdir(), 'contractor-home-'));
    dataDir = join(home, '.contractor');
    mkdirSync(join(dataDir, 'knowledge'), { recursive: true });
    const clause = (id, text, required) => ({ id, name: id, text, required, appliesTo: ['contract'] });
    writeFileSync(join(dataDir, 'knowledge', 'clauses-db.json'), JSON.stringify({
      clauses: { earlyTermination: { category: 'סיום', clauses: [clause('own', OWN_CLAUSE, true), clause('other', 'סעיף אחר', false)] } },
      serviceTemplates: [],
    }));
    server = await startTestServer({ CONTRACTOR_DATA_DIR: dataDir });
  });
  after(async () => {
    await server?.stop();
    rmSync(home, { recursive: true, force: true });
  });

  async function generate(fields = {}) {
    const res = await fetch(`${server.baseUrl}/api/generate-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ docType: 'contract', clientName: 'לקוח', projectDescription: 'פרויקט', documentDate: '2027-02-03', ...fields }),
    });
    assert.equal(res.status, 200);
    return Buffer.from(await res.arrayBuffer());
  }
  const text = async (buffer) => (await mammoth.extractRawText({ buffer })).value;
  const generatedFiles = async () => (await (await fetch(`${server.baseUrl}/api/documents`)).json()).generated.map(f => f.name);

  it('takes clauses from the user\'s clause database', async () => {
    assert.match(await text(await generate()), new RegExp(OWN_CLAUSE));
  });

  it('includes exactly the ticked clauses, also when none are ticked', async () => {
    const one = await text(await generate({ selectedClauses: ['other'] }));
    assert.match(one, /סעיף אחר/);
    assert.doesNotMatch(one, new RegExp(OWN_CLAUSE));
    const none = await text(await generate({ selectedClauses: [] }));
    assert.doesNotMatch(none, new RegExp(`${OWN_CLAUSE}|סעיף אחר`));
  });

  it('shows the chosen document date', async () => {
    assert.match(await text(await generate()), /3\.2\.27/);
  });

  it('shows the same installments and payment notes in the preview and the Word file', async () => {
    const fields = {
      paymentTerms: { type: 'custom', installments: [{ percentage: 60, description: 'בחתימה' }, 40, 0] },
      paymentNotes: 'שוטף + 30',
    };
    const res = await fetch(`${server.baseUrl}/api/preview-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ docType: 'contract', clientName: 'לקוח', projectDescription: 'פרויקט', ...fields }),
    });
    for (const shown of [await res.text(), await text(await generate(fields))]) {
      assert.match(shown, /בחתימה/);
      assert.match(shown, /תשלום 2/);
      assert.doesNotMatch(shown, /תשלום 3/);
      assert.match(shown, /שוטף \+ 30/);
    }
  });

  it('puts the uploaded logo in the footer', async () => {
    const form = new FormData();
    form.append('logo', new Blob([LOGO], { type: 'image/png' }), 'logo.png');
    assert.equal((await fetch(`${server.baseUrl}/api/user-profile/logo`, { method: 'POST', body: form })).status, 200);
    const zip = await JSZip.loadAsync(await generate());
    const images = await Promise.all(Object.values(zip.files).filter(f => /^word\/media\/.+/.test(f.name)).map(f => f.async('nodebuffer')));
    assert.ok(images.some(image => image.equals(LOGO)));
  });

  it('lets saved documents be downloaded from the hidden data folder', async () => {
    const [name] = await generatedFiles();
    const res = await fetch(`${server.baseUrl}/api/download/output/${encodeURIComponent(name)}`);
    assert.equal(res.status, 200);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), readFileSync(join(dataDir, 'output', name)));
  });

  it('never overwrites an earlier document after one was deleted', async () => {
    const before = await generatedFiles();
    rmSync(join(dataDir, 'output', before.find(name => name.endsWith(' 1.docx'))));
    await generate();
    const now = await generatedFiles();
    assert.equal(now.length, before.length);
  });
});
