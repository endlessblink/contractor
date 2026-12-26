// TASK-026..031: five document looks. A look changes how a document looks, never what was written in it.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import mammoth from 'mammoth';
import { generateDocument } from '../src/generate-quote.mjs';
import { renderPreviewHTML } from '../src/render-preview.mjs';
import { mapFormStateToDocument } from '../src/contractor-services.mjs';
import { DEFAULT_DOC_TEMPLATE, DOC_TEMPLATES, resolveDocTemplate, formatDocDate } from '../src/shared/doc-templates.mjs';

const clausesDb = JSON.parse(readFileSync(new URL('../knowledge/clauses-db.json', import.meta.url), 'utf-8'));
const KEYS = DOC_TEMPLATES.map(t => t.key);
const WRITTEN = ['לקוחה לבדיקה', 'חברת בדיקה', 'תיאור לבדיקה', 'שירות לבדיקה', 'פריט לבדיקה', 'זמנים לבדיקה', 'הערה לבדיקה', '5.3.2026'];
const form = (docType, docTemplate) => ({
  docType, docTemplate, documentDate: '2026-03-05',
  clientName: 'לקוחה לבדיקה', clientCompany: 'חברת בדיקה', projectDescription: 'תיאור לבדיקה', serviceDetails: 'שירות לבדיקה',
  pricingItems: [{ desc: 'פריט לבדיקה', qty: 2, price: 1500 }], paymentStructure: 'two', timeline: 'זמנים לבדיקה', notes: 'הערה לבדיקה',
});
const data = (docType, key, userProfile = { name: 'ספקית לבדיקה' }) => ({ ...mapFormStateToDocument(form(docType, key)), userProfile });
const preview = (docType, key, profile) => renderPreviewHTML(data(docType, key, profile), { clausesDb });
const wordText = async (docType, key) => (await mammoth.extractRawText({ buffer: await generateDocument(data(docType, key)) })).value;

describe('document looks', () => {
  it('there are five, and the default is one of them', () => {
    assert.deepEqual(KEYS, ['standard', 'clear', 'professional', 'creative', 'legal']);
    assert.ok(KEYS.includes(DEFAULT_DOC_TEMPLATE));
  });

  it('the document choice wins, then the settings, then the standard look', () => {
    assert.equal(resolveDocTemplate('legal', 'clear').key, 'legal');
    assert.equal(resolveDocTemplate('', 'clear').key, 'clear');
    assert.equal(resolveDocTemplate('no-such-look', undefined).key, 'standard');
    assert.match(preview('quote', '', { docTemplate: 'creative' }), /data-doc-template="creative"/);
    assert.match(preview('quote', 'legal', { docTemplate: 'creative' }), /data-doc-template="legal"/);
  });

  for (const key of KEYS) {
    for (const docType of ['quote', 'contract', 'workOrder']) {
      it(`${key} ${docType}: everything written is in the Word document and in the preview`, async () => {
        const word = await wordText(docType, key);
        const html = preview(docType, key);
        for (const text of WRITTEN) {
          assert.ok(word.includes(text), `Word is missing: ${text}`);
          assert.ok(html.includes(text), `preview is missing: ${text}`);
        }
      });
    }
  }

  it('only the clear look drops legal sections, and only in quotes', async () => {
    const title = 'התחייבויות הלקוח';
    assert.ok((await wordText('quote', 'standard')).includes(title), 'the sample must have a legal section');
    for (const key of KEYS) {
      assert.ok((await wordText('contract', key)).includes(title), `${key} contract`);
      assert.equal((await wordText('quote', key)).includes(title), key !== 'clear', `${key} quote`);
      assert.equal(/<h2[^>]*>[^<]*התחייבויות הלקוח/.test(preview('quote', key)), key !== 'clear', `${key} quote preview`);
    }
  });

  it('a chosen date is printed the way dates are written here', () => {
    assert.equal(formatDocDate('2026-12-26'), '26.12.2026');
    assert.equal(formatDocDate('בקרוב'), 'בקרוב');
  });
});
