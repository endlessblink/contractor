import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, readdirSync, statSync } from 'fs';
import { homedir } from 'os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Detect if running inside a pkg binary
export const IS_PKG = typeof process.pkg !== 'undefined';

// Snapshot directory — where bundled read-only assets live (inside pkg snapshot or project root in dev)
export const SNAPSHOT_DIR = join(__dirname, '..');

// App directory (where executable lives, or project root in dev)
export const APP_DIR = IS_PKG
  ? dirname(process.execPath)
  : SNAPSHOT_DIR;

// User data directory — always writable, persists across updates
// CONTRACTOR_DATA_DIR env var allows override for testing
export const USER_DATA_DIR = process.env.CONTRACTOR_DATA_DIR || (IS_PKG
  ? join(homedir(), '.contractor')
  : join(APP_DIR, 'data'));

export function isEffectivelyEmptyClausesDb(db) {
  if (!db || typeof db !== 'object') return false;
  const clauses = db.clauses && typeof db.clauses === 'object' ? db.clauses : {};
  const clauseCount = Object.values(clauses).reduce((sum, cat) => (
    sum + (Array.isArray(cat?.clauses) ? cat.clauses.length : 0)
  ), 0);
  const templateCount = Array.isArray(db.serviceTemplates) ? db.serviceTemplates.length : 0;
  const paymentPatternCount = Array.isArray(db.paymentPatterns) ? db.paymentPatterns.length : 0;
  const standardTermCount = db.standardTerms && typeof db.standardTerms === 'object'
    ? Object.keys(db.standardTerms).length
    : 0;

  return clauseCount === 0
    && templateCount === 0
    && paymentPatternCount === 0
    && standardTermCount === 0;
}

function seedFileIfMissingOrEmpty({ src, dest, emptyCheck }) {
  if (!existsSync(dest)) {
    copyFileSync(src, dest);
    return true;
  }

  if (emptyCheck) {
    const current = JSON.parse(readFileSync(dest, 'utf-8'));
    const seeded = JSON.parse(readFileSync(src, 'utf-8'));
    if (emptyCheck(current) && !emptyCheck(seeded)) {
      copyFileSync(src, dest);
      return true;
    }
  }

  return false;
}

function copyDirectoryMissingOnly(srcDir, destDir) {
  if (!existsSync(srcDir)) return 0;
  if (srcDir === destDir) return 0;

  let copied = 0;
  mkdirSync(destDir, { recursive: true });
  for (const name of readdirSync(srcDir)) {
    const src = join(srcDir, name);
    const dest = join(destDir, name);
    const stat = statSync(src);
    if (stat.isDirectory()) {
      copied += copyDirectoryMissingOnly(src, dest);
    } else if (!existsSync(dest)) {
      copyFileSync(src, dest);
      copied += 1;
    }
  }
  return copied;
}

export function initUserDataDir() {
  const dirs = ['knowledge', 'output', 'uploads', 'projects', 'references', 'skills'];
  for (const d of dirs) mkdirSync(join(USER_DATA_DIR, d), { recursive: true });

  const seeds = [
    {
      src: join(SNAPSHOT_DIR, 'knowledge', 'clauses-db.sample.json'),
      dest: join(USER_DATA_DIR, 'knowledge', 'clauses-db.json'),
      emptyCheck: isEffectivelyEmptyClausesDb,
    },
    {
      src: join(SNAPSHOT_DIR, 'data', 'user-profile.example.json'),
      dest: join(USER_DATA_DIR, 'user-profile.json'),
    },
    {
      src: join(SNAPSHOT_DIR, 'skills', 'hebrew-document-generator.md'),
      dest: join(USER_DATA_DIR, 'skills', 'hebrew-document-generator.md'),
    },
    {
      src: join(SNAPSHOT_DIR, 'skills', 'israeli-cv-builder.md'),
      dest: join(USER_DATA_DIR, 'skills', 'israeli-cv-builder.md'),
    },
  ];

  for (const { src, dest, emptyCheck } of seeds) {
    if (!existsSync(dest) || emptyCheck) {
      try {
        seedFileIfMissingOrEmpty({ src, dest, emptyCheck });
      } catch {
        if (dest.endsWith('user-profile.json')) {
          writeFileSync(dest, JSON.stringify({
            name: '', nameEn: '', company: '', companyHe: '',
            title: '', titleEn: '', email: '', website: '', phone: '',
            logoPath: '', language: 'he', currency: '₪', setupComplete: false,
            aiProvider: 'anthropic', aiModel: 'claude-haiku-4-5-20251001',
            aiApiKey: '', useClaudeOAuth: false,
          }, null, 2));
        }
      }
    }
  }

  copyDirectoryMissingOnly(
    join(SNAPSHOT_DIR, 'data', 'references'),
    join(USER_DATA_DIR, 'references')
  );
}

export function resolveAsset(...parts) {
  return join(APP_DIR, ...parts);
}

export function resolveData(...parts) {
  return join(USER_DATA_DIR, ...parts);
}
