import { dirname, extname, join } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';

const MAX_SEGMENT_BYTES = 180;

export function decodeMultipartFilename(value) {
  const raw = String(value || '').trim();
  if (!raw) return 'upload';

  if (/[ÃÂ×Ø]/.test(raw)) {
    const decoded = Buffer.from(raw, 'latin1').toString('utf8');
    if (decoded && !decoded.includes('\uFFFD')) return decoded;
  }

  return raw;
}

export function decodeLegacyFilename(value) {
  return decodeMultipartFilename(value);
}

function byteLength(value) {
  return Buffer.byteLength(value, 'utf8');
}

function trimToBytes(value, maxBytes) {
  let output = '';
  for (const char of value) {
    if (byteLength(output + char) > maxBytes) break;
    output += char;
  }
  return output || 'file';
}

export function safePathSegment(segment, { preserveExtension = false } = {}) {
  const cleaned = decodeMultipartFilename(segment)
    .replace(/[\0-\x1f\x7f]/g, '')
    .replace(/[<>:"|?*]/g, '-')
    .trim();

  const safe = cleaned && cleaned !== '.' && cleaned !== '..' ? cleaned : 'file';
  if (byteLength(safe) <= MAX_SEGMENT_BYTES) return safe;

  if (!preserveExtension) return trimToBytes(safe, MAX_SEGMENT_BYTES);

  const ext = extname(safe);
  const base = ext ? safe.slice(0, -ext.length) : safe;
  const extBytes = byteLength(ext);
  const maxBaseBytes = Math.max(20, MAX_SEGMENT_BYTES - extBytes);
  return `${trimToBytes(base, maxBaseBytes)}${ext}`;
}

export function safeRelativeUploadPath(originalName, relativePath) {
  const source = String(relativePath || originalName || 'upload').replace(/\\/g, '/');
  const rawSegments = source.split('/').filter(Boolean);
  const segments = rawSegments
    .filter(segment => segment !== '.' && segment !== '..')
    .map((segment, index) => safePathSegment(segment, { preserveExtension: index === rawSegments.length - 1 }));

  return segments.length ? segments.join('/') : safePathSegment(originalName || 'upload', { preserveExtension: true });
}

export function displayRelativePath(relativePath) {
  return String(relativePath || '')
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .map(decodeLegacyFilename)
    .join('/');
}

export function uniqueUploadDestination(rootDir, relativePath) {
  const safeRelativePath = safeRelativeUploadPath(relativePath, relativePath);
  const parts = safeRelativePath.split('/');
  const filename = parts.pop() || 'upload';
  const folder = parts.length ? join(rootDir, ...parts) : rootDir;
  mkdirSync(folder, { recursive: true });

  let candidate = join(folder, filename);
  if (!existsSync(candidate)) return { path: candidate, relativePath: safeRelativePath };

  const ext = extname(filename);
  const base = ext ? filename.slice(0, -ext.length) : filename;
  for (let i = 2; i < 10000; i += 1) {
    const nextName = safePathSegment(`${base} (${i})${ext}`, { preserveExtension: true });
    candidate = join(folder, nextName);
    if (!existsSync(candidate)) {
      return {
        path: candidate,
        relativePath: [...parts, nextName].join('/'),
      };
    }
  }

  throw new Error(`Could not create unique filename for ${filename}`);
}
