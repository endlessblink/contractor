import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const indexHtml = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

describe('frontend Knowledge extraction regressions', () => {
  it('renders extraction details collapsed behind bulk approval by default', () => {
    assert.ok(indexHtml.includes('אשר הכל והוסף למאגר'), 'extraction panel should expose bulk approval as the primary action');
    assert.ok(indexHtml.includes('פתח לבדיקה פרטנית'), 'extraction panel should provide optional detailed review');
    assert.ok(indexHtml.includes('class="extraction-items collapsed"'), 'individual clause cards should be collapsed by default');
    assert.ok(indexHtml.includes("data-action=\"toggle-review\""), 'detailed review toggle should be wired');
    assert.ok(indexHtml.includes('function decodeLegacyFilename'), 'legacy mojibake source filenames should be decoded before display');
    assert.ok(indexHtml.includes('class="extraction-source-list collapsed"'), 'source document list should be collapsed by default');
    assert.ok(indexHtml.includes('מסמכים נותחו'), 'source documents should be summarized by count instead of dumped inline');
  });
});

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
