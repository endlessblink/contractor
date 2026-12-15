// TASK-046 class guard: every path that moves the form to another document must (1) save the open
// document under its own type and (2) start the next one from an empty form. The full behaviour is
// covered in the browser by e2e/doc-switch-isolation.test.mjs; this checks the paths that need an AI
// reply (chat "fill form" and file import) and cannot run in that test.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(__dirname, '..', 'public', 'index.html'), 'utf-8');
const slice = (start, end) => {
  const a = html.indexOf(start);
  assert.notStrictEqual(a, -1, `missing: ${start}`);
  const b = html.indexOf(end, a);
  assert.notStrictEqual(b, -1, `missing after ${start}: ${end}`);
  return html.slice(a, b);
};
const paths = {
  'document type change': slice("docTypeSelect.addEventListener('change'", 'updateClausesSectionVisibility();\n'),
  'chat fill form': slice('addFillFormBtn(formData) {', 'switchTab('),
  'file import fill': slice("modalFillBtn.addEventListener('click'", 'function renderAnalysisModal'),
};

describe('TASK-046: switching documents never carries one document into another', () => {
  for (const [name, code] of Object.entries(paths)) {
    it(`${name}: saves the open document under its own type`, () => {
      assert.doesNotMatch(code, /_projectFormStates\[[^\]]+\]\s*=\s*getFormState\(\)/, 'getFormState() without the open type saves it under the new type');
      assert.doesNotMatch(code, /saveProjectForm\(\)/, 'saveProjectForm() without a state reads the form after it changed type');
    });
  }
  it('restoring a saved document starts from an empty form', () => {
    const restore = slice('function restoreFormState(state) {', '// Restore template/service selector');
    assert.ok(restore.indexOf('clearFormFields()') !== -1 && restore.indexOf('clearFormFields()') < restore.indexOf('prefillForm('));
  });
  it('filling another document type starts from an empty form', () => {
    for (const name of ['chat fill form', 'file import fill']) {
      const code = paths[name];
      assert.ok(code.indexOf('clearFormFields()') !== -1 && code.indexOf('clearFormFields()') < code.indexOf('prefillForm('), name);
    }
  });
  it('only a CV document stores CV data', () => {
    assert.match(slice('function getFormState(', 'return {'), /docType === 'cv' \? syncCvEditorToGenericFields\(\) : null/);
  });
  it('nothing is saved for a project before its form has loaded', () => {
    assert.match(slice('async function saveProjectForm(', 'try {'), /_formLoadedFor !== currentProjectId/);
  });
});

describe('TASK-046: a blocked save never reports success', () => {
  it('saveProjectForm reports a blocked or failed save, and the save button shows the error for it', () => {
    const save = slice('async function saveProjectForm(', 'function scheduleFormAutosave');
    assert.match(save, /_formLoadedFor !== currentProjectId\) return false/);
    assert.match(save, /return false;\n\s*\}\n\s*\}/);
    const button = slice("saveFormBtn.addEventListener('click'", "classList.add('saved')");
    assert.match(button, /await saveProjectForm\(\) === false\) throw/);
  });
});
