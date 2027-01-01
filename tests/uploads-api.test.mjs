import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/test-server.mjs';

let server;
let BASE_URL;
const folder = `תיקייה-לבדיקה`;
const longName = `${'מסמך ארוך מאוד '.repeat(9)}.pdf`;

function upload(endpoint, relativePath, content = 'pdf') {
  const form = new FormData();
  form.append('files', new Blob([content]), relativePath);
  form.append('relativePaths', relativePath);
  return fetch(`${BASE_URL}${endpoint}`, { method: 'POST', body: form });
}

const listUploads = async () => (await (await fetch(`${BASE_URL}/api/documents`)).json()).uploaded.map(f => f.name);
const remove = (name) => fetch(`${BASE_URL}/api/documents/uploads?${new URLSearchParams({ filename: name })}`, { method: 'DELETE' });

describe('Uploads from a folder', () => {
  before(async () => { server = await startTestServer(); BASE_URL = server.baseUrl; });
  after(() => server?.stop());

  it('keeps the folder and a long Hebrew name, and the file can be downloaded', async () => {
    const res = await upload('/api/upload', `${folder}/${longName}`, 'תוכן');
    assert.equal(res.status, 200);
    const [{ filename }] = (await res.json()).files;
    assert.ok(filename.startsWith(`${folder}/מסמך ארוך`), filename);
    assert.ok(filename.endsWith('.pdf'));
    assert.ok((await listUploads()).includes(filename));

    const download = await fetch(`${BASE_URL}/api/download/uploads/${encodeURIComponent(filename)}`);
    assert.equal(download.status, 200);
    assert.equal(await download.text(), 'תוכן');
  });

  it('does not overwrite a file with the same name', async () => {
    await upload('/api/upload', `${folder}/כפול.pdf`, 'א');
    const second = await (await upload('/api/upload', `${folder}/כפול.pdf`, 'ב')).json();
    assert.equal(second.files[0].filename, `${folder}/כפול (2).pdf`);
  });

  it('deletes one file and leaves the rest', async () => {
    assert.equal((await remove(`${folder}/כפול.pdf`)).status, 200);
    const names = await listUploads();
    assert.ok(!names.includes(`${folder}/כפול.pdf`));
    assert.ok(names.includes(`${folder}/כפול (2).pdf`));
  });

  it('cannot reach files outside the uploads folder', async () => {
    const outside = encodeURIComponent('../user-profile.json');
    assert.equal((await fetch(`${BASE_URL}/api/download/uploads/${outside}`)).status, 400);
    assert.equal((await remove('../user-profile.json')).status, 404);
  });

  it('lists and deletes a reference uploaded inside a folder', async () => {
    assert.equal((await upload('/api/references/upload', `${folder}/חוזה.pdf`)).status, 200);
    const refs = async () => (await (await fetch(`${BASE_URL}/api/references`)).json()).references
      .filter(r => r.folder === folder);
    assert.deepEqual((await refs()).map(r => r.name), ['חוזה.pdf']);
    const query = new URLSearchParams({ filename: `${folder}/חוזה.pdf` });
    assert.equal((await fetch(`${BASE_URL}/api/references/file?${query}`, { method: 'DELETE' })).status, 200);
    assert.deepEqual(await refs(), []);
  });
});
