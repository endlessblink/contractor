import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Buffer } from 'node:buffer';
import {
  decodeMultipartFilename,
  displayRelativePath,
  safeRelativeUploadPath,
} from '../src/upload-paths.mjs';

describe('upload path helpers', () => {
  it('decodes mojibake multipart Hebrew filenames', () => {
    const hebrew = 'הצעת מחיר.docx';
    const mojibake = Buffer.from(hebrew, 'utf8').toString('latin1');

    assert.equal(decodeMultipartFilename(mojibake), hebrew);
  });

  it('preserves safe relative folder paths', () => {
    assert.equal(
      safeRelativeUploadPath('ignored.docx', '2026/לקוח/הצעה.docx'),
      '2026/לקוח/הצעה.docx',
    );
  });

  it('decodes legacy mojibake folder paths for display', () => {
    const hebrewPath = 'תיקיה/הצעת מחיר.pdf';
    const mojibakePath = hebrewPath
      .split('/')
      .map(part => Buffer.from(part, 'utf8').toString('latin1'))
      .join('/');

    assert.equal(displayRelativePath(mojibakePath), hebrewPath);
  });

  it('removes traversal segments from relative paths', () => {
    assert.equal(
      safeRelativeUploadPath('x.docx', '../safe/../../file.docx'),
      'safe/file.docx',
    );
  });

  it('caps long filename segments while keeping the extension', () => {
    const longName = `${'שם'.repeat(140)}.docx`;
    const safe = safeRelativeUploadPath(longName);

    assert.ok(Buffer.byteLength(safe, 'utf8') <= 180);
    assert.ok(safe.endsWith('.docx'));
  });
});
