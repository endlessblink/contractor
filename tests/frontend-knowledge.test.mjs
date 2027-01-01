import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const indexHtml = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

describe('frontend Markdown import regressions', () => {
  it('accepts Markdown in the Knowledge upload surface', () => {
    assert.ok(indexHtml.includes('accept=".docx,.pdf,.md"'), 'Knowledge upload should accept Markdown files');
    assert.ok(indexHtml.includes('/api/import-markdown'), 'Markdown files should use the import endpoint');
  });

  it('restores descriptive imported payment installments', () => {
    assert.ok(indexHtml.includes('paymentInstallments'), 'form state should preserve descriptive installments');
    assert.ok(indexHtml.includes('paymentNotes'), 'form state should preserve additional payment terms');
  });
});
