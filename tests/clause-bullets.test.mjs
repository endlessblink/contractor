import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPreviewHTML } from '../src/render-preview.mjs';

const CATEGORIES = [
  'clientObligations', 'earlyTermination', 'revisions', 'deliveryProcess',
  'intellectualProperty', 'aiDisclaimers', 'warrantyAndCompletion',
  'commercialResponsibility', 'confidentiality', 'projectTermination', 'generalTerms',
];

// One recognisable clause per category, so the test covers every section
// regardless of which clauses the shipped sample happens to include.
const clausesDb = {
  clauses: Object.fromEntries(CATEGORIES.map(key => [key, {
    clauses: [{ id: key, text: `סעיף ${key}`, appliesTo: ['contract'] }],
  }])),
};

// Regression: six of these sections used to render as prose paragraphs.
test('every clause section renders as a bullet list', () => {
  const html = renderPreviewHTML({
    documentType: 'contract',
    clientName: 'בדיקה',
    projectDescription: 'פרויקט בדיקה',
    pricingItems: [{ description: 'שירות', quantity: 1, unitPrice: 1000 }],
  }, { clausesDb });

  for (const key of CATEGORIES) {
    assert.ok(html.includes(`<li>סעיף ${key}</li>`), `${key} is not a bullet`);
  }
});
