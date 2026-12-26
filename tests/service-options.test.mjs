// TASK-006: the service-options parser and the bullet stripper live in one doc-skills module,
// shared by the Word document and the HTML preview, so the two can never drift apart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseServiceDetails,
  stripBullet,
  isOptionMetaLine,
} from '../src/shared/doc-skills/service-options.mjs';

test('option lines become options; following lines become details split by sentence', () => {
  const { options, plainLines } = parseServiceDetails(
    [
      'פתיחה כללית.',
      'אופציה 1 – אופציה 1 - אתר תדמית. כולל עמוד בית.',
      '• עיצוב מותאם. שלושה סבבי תיקונים.',
      'אופציה 2: חנות',
      '- סליקה',
    ].join('\n'),
  );
  assert.deepEqual(plainLines, ['פתיחה כללית.']);
  assert.deepEqual(options, [
    {
      label: 'אופציה 1',
      title: 'אתר תדמית.',
      details: ['כולל עמוד בית.', 'עיצוב מותאם.', 'שלושה סבבי תיקונים.'],
    },
    { label: 'אופציה 2', title: 'חנות', details: ['סליקה'] },
  ]);
});

test('empty and blank input gives nothing', () => {
  assert.deepEqual(parseServiceDetails(''), { options: [], plainLines: [] });
  assert.deepEqual(parseServiceDetails('\n  \n'), { options: [], plainLines: [] });
});

test('stripBullet removes one leading bullet or dash of any kind', () => {
  assert.equal(stripBullet('• שורה'), 'שורה');
  assert.equal(stripBullet('– שורה'), 'שורה');
  assert.equal(stripBullet('‣שורה'), 'שורה');
  assert.equal(stripBullet('שורה - באמצע'), 'שורה - באמצע');
});

test('meta lines about choosing an option are recognised', () => {
  assert.equal(isOptionMetaLine('יש לבחור אחת מהאופציות'), true);
  assert.equal(isOptionMetaLine('שתי אופציות לבחירה'), true);
  assert.equal(isOptionMetaLine('אתר תדמית'), false);
});

test('neither renderer keeps its own copy of the parser', () => {
  for (const file of ['src/generate-quote.mjs', 'src/render-preview.mjs']) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /line\.match\(\/\^אופציה/, `${file} still parses options itself`);
    assert.match(src, /from ['"]\.\/shared\/doc-skills\/service-options\.mjs['"]/, `${file} must use the shared parser`);
  }
});
