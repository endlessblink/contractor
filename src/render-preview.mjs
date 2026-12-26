/**
 * HTML Preview Renderer
 *
 * Takes the same form data as generate-quote.mjs but outputs an HTML string
 * instead of DOCX nodes. Isomorphic: works in both Node.js and browser.
 */

import { processDocData } from './shared/doc-skills/index.mjs';
import { renderQuotePreview } from './quote-preview.mjs';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Escape HTML special characters */
function esc(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string' && value.trim()) return value.split('\n').map(v => v.trim()).filter(Boolean);
  return [];
}

function buildCvFallbackSections(data) {
  const sections = [];
  const timeline = normalizeArray(data.timeline);
  const notes = normalizeArray(data.notes);

  if (timeline.length > 0) sections.push({ title: 'ניסיון / ציר זמן', items: timeline });
  if (notes.length > 0) sections.push({ title: 'מידע נוסף', items: notes });

  return sections;
}

// ─── CSS ─────────────────────────────────────────────────────────────────────

const PREVIEW_CSS = `
<style>
.doc-preview {
  font-family: 'Heebo', Arial, sans-serif;
  font-size: 11pt;
  color: #1a1a1a;
  background: #fff;
  max-width: 210mm;
  min-height: 297mm;
  margin: 0 auto;
  padding: 22mm 24mm 26mm 24mm;
  box-shadow: 0 1px 6px rgba(0,0,0,0.10);
  line-height: 1.6;
  box-sizing: border-box;
}
.doc-paragraph {
  margin: 0 0 6px 0;
  text-align: justify;
}
.cv-header {
  text-align: center;
  margin-bottom: 18px;
}
.cv-name {
  font-size: 26pt;
  font-weight: 700;
  margin: 0 0 2px 0;
  color: #111827;
}
.cv-headline {
  margin: 0 0 6px 0;
  color: #374151;
  font-size: 12.5pt;
}
.cv-contact {
  direction: ltr;
  unicode-bidi: plaintext;
  color: #374151;
  font-size: 9.5pt;
  margin: 0;
}
.cv-section-title {
  border-bottom: 2px solid #0F6674;
  color: #0F6674;
  font-size: 13pt;
  font-weight: 700;
  margin: 16px 0 8px 0;
  padding-bottom: 3px;
}
.cv-role {
  font-weight: 700;
  margin: 8px 0 3px 0;
}
.cv-list {
  margin: 0 20px 0 0;
  padding: 0 20px 0 0;
}
.cv-list li {
  margin-bottom: 3px;
}
</style>
`;

function renderCvPreviewHTML(data) {
  const cv = data.cvData || {};
  const fullName = cv.fullName || data.clientName || data.userProfile?.nameEn || data.userProfile?.name || 'קורות חיים';
  const headline = cv.headline || data.projectDescription || data.userProfile?.title || '';
  const location = cv.location || '';
  const profile = cv.profile || data.serviceDetails || '';
  const phone = cv.phone || data.userProfile?.phone || '';
  const email = cv.email || data.userProfile?.email || '';
  const website = cv.website || data.userProfile?.website || '';
  const links = Array.isArray(cv.links) ? cv.links : [];
  const sections = normalizeArray(cv.sections);
  const fallbackSections = sections.length > 0 ? [] : buildCvFallbackSections(data);
  const contactParts = [phone, email, website, ...links.map(link => link.url ? `${link.label || ''}: ${link.url}`.trim() : link.label).filter(Boolean)];
  const parts = [PREVIEW_CSS, '<div class="doc-preview" dir="rtl">'];

  parts.push('<header class="cv-header">');
  parts.push(`<h1 class="cv-name">${esc(fullName)}</h1>`);
  if (headline || location) parts.push(`<p class="cv-headline">${esc([headline, location].filter(Boolean).join(' · '))}</p>`);
  if (contactParts.length > 0) parts.push(`<p class="cv-contact">${contactParts.map(esc).join(' · ')}</p>`);
  parts.push('</header>');

  if (profile) {
    parts.push('<section>');
    parts.push('<h2 class="cv-section-title">פרופיל</h2>');
    parts.push(`<p class="doc-paragraph">${esc(profile)}</p>`);
    parts.push('</section>');
  }

  for (const section of [...sections, ...fallbackSections]) {
    if (!section || !section.title) continue;
    parts.push('<section>');
    parts.push(`<h2 class="cv-section-title">${esc(section.title)}</h2>`);
    for (const item of normalizeArray(section.items)) {
      if (typeof item === 'string') {
        parts.push(`<ul class="cv-list"><li>${esc(item)}</li></ul>`);
        continue;
      }
      const role = [item.title, item.organization].filter(Boolean).join(' — ');
      const roleLine = item.dates || item.date ? `${role}   ${item.dates || item.date}` : role;
      if (roleLine) parts.push(`<p class="cv-role">${esc(roleLine)}</p>`);
      const bullets = normalizeArray(item.bullets || item.details || item.description);
      if (bullets.length > 0) {
        parts.push('<ul class="cv-list">');
        bullets.forEach(bullet => parts.push(`<li>${esc(bullet)}</li>`));
        parts.push('</ul>');
      }
    }
    parts.push('</section>');
  }

  const skills = normalizeArray(cv.skills);
  if (skills.length > 0) {
    parts.push('<section><h2 class="cv-section-title">כישורים וכלים</h2><ul class="cv-list">');
    for (const skillGroup of skills) {
      if (typeof skillGroup === 'string') {
        parts.push(`<li>${esc(skillGroup)}</li>`);
      } else {
        const items = normalizeArray(skillGroup.items).join(', ');
        const line = [skillGroup.category, items].filter(Boolean).join(' — ');
        if (line) parts.push(`<li>${esc(line)}</li>`);
      }
    }
    parts.push('</ul></section>');
  }

  const languages = normalizeArray(cv.languages);
  if (languages.length > 0) {
    parts.push('<section><h2 class="cv-section-title">שפות</h2><ul class="cv-list">');
    languages.forEach(language => parts.push(`<li>${esc(language)}</li>`));
    parts.push('</ul></section>');
  }

  parts.push('</div>');
  return parts.join('\n');
}

// ─── Main Renderer ───────────────────────────────────────────────────────────

/**
 * Render document data as an HTML preview string.
 *
 * @param {Object} data - Same shape as generateDocument() receives
 * @param {Object} [options] - Optional overrides
 * @param {Object} [options.clausesDb] - Pre-loaded clauses DB (browser passes this; Node loads from disk)
 * @returns {string} Complete HTML string for preview
 */
export function renderPreviewHTML(data, options = {}) {
  // Attach clauses DB so the dedupe-notes skill can reconcile notes against
  // clauses (same as generateDocument), keeping preview consistent with output.
  if (options.clausesDb) data._clausesDb = options.clausesDb;

  // Run doc-skills pipeline (mutates data in-place)
  processDocData(data);

  if (data.documentType === 'cv') return renderCvPreviewHTML(data);
  return renderQuotePreview(data, options.clausesDb || null);

}
