import { describe, it } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexHtml = readFileSync(join(__dirname, '..', 'public', 'index.html'), 'utf-8');

function getModalFillHandler() {
  const start = indexHtml.indexOf("modalFillBtn.addEventListener('click'");
  assert.notStrictEqual(start, -1, 'modalFillBtn click handler should exist');
  const end = indexHtml.indexOf('function renderAnalysisModal', start);
  assert.notStrictEqual(end, -1, 'renderAnalysisModal should follow modal fill handler');
  return indexHtml.slice(start, end);
}

describe('frontend CV import regressions', () => {
  it('copies analysis data before closing the modal', () => {
    const handler = getModalFillHandler();
    const copyIndex = handler.indexOf('const d = currentAnalysisData');
    const closeIndex = handler.indexOf('closeAnalysisModal()');

    assert.ok(copyIndex !== -1, 'handler should copy currentAnalysisData into a local const');
    assert.ok(closeIndex !== -1, 'handler should close the analysis modal');
    assert.ok(copyIndex < closeIndex, 'analysis data must be copied before closeAnalysisModal clears it');
  });

  it('activates the document create editor without relying on late scoped navigation helpers', () => {
    const handler = getModalFillHandler();

    assert.ok(handler.includes("document.getElementById('view-document')?.classList.add('active')"), 'handler should activate the document view');
    assert.ok(handler.includes("document.getElementById('panel-create')?.classList.add('active')"), 'handler should activate the create panel');
    assert.ok(handler.includes("localStorage.setItem('activeTab', 'create')"), 'handler should persist the create tab');
    assert.ok(!handler.includes('navigate('), 'handler should not call navigate(), which is declared later in another script scope');
    assert.ok(!handler.includes('switchTab('), 'handler should not call switchTab(), which is not reliable from this modal path');
  });

  it('uses the rendered folder as analysis source for generated documents', () => {
    assert.ok(indexHtml.includes("const analyzeSource = options.isReference ? 'references' : folder;"), 'rendered file cards should preserve output vs uploads source');
    assert.ok(!indexHtml.includes("const analyzeSource = options.isReference ? 'references' : 'uploads';"), 'generated output files must not be analyzed as uploads');
  });

  it('restores the CV workspace from ?view=cv on page load', () => {
    assert.ok(indexHtml.includes("['home', 'clients', 'projects', 'cv'].includes(urlView)"), 'URL restore should allow the CV hub view');
    assert.ok(indexHtml.includes("case 'cv': renderCvWorkspace(); break;"), 'CV hub view should render the CV workspace');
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
