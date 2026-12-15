/**
 * Service options doc-skill helpers (TASK-006)
 *
 * One parser for the "פירוט השירות" text, shared by the Word document (generate-quote.mjs)
 * and the HTML preview (render-preview.mjs), so the two always show the same options.
 * Isomorphic: no DOM or Node.js dependencies.
 */

const OPTION_LINE_RE = /^אופציה\s*(\d+)\s*[–—\-:]\s*(.*)/;
const OPTION_PREFIX_RE = /^אופציה\s*\d+\s*[–—\-:]\s*/;
const DETAIL_BULLET_RE = /^[•\-]\s*/;
const ANY_BULLET_RE = /^[•‣⁃◦•·‣\-–—]\s*/;
const SENTENCE_SPLIT_RE = /(?<=\.)\s+/;
const OPTION_META_RE = /אופציו?ת.*לבחירה|יש לבחור/i;

/** Strip one leading bullet or dash character of any kind. */
export function stripBullet(text) {
  return text.replace(ANY_BULLET_RE, '').trim();
}

/** A sentence about choosing between options; hidden when the options table is shown. */
export function isOptionMetaLine(line) {
  return OPTION_META_RE.test(line);
}

/**
 * Split service details into options ("אופציה N – title. details...") and plain lines.
 * Lines after an option line become that option's details, one per sentence.
 *
 * @param {string} serviceDetails
 * @returns {{ options: {label: string, title: string, details: string[]}[], plainLines: string[] }}
 */
export function parseServiceDetails(serviceDetails) {
  const lines = String(serviceDetails || '').split('\n').filter((l) => l.trim());
  const options = [];
  const plainLines = [];
  let currentOpt = null;

  for (const line of lines) {
    const optMatch = line.match(OPTION_LINE_RE);
    if (optMatch) {
      // Strip a repeated "אופציה X – " from the title; first sentence is the title.
      const title = optMatch[2].trim().replace(OPTION_PREFIX_RE, '').trim();
      const titleSentences = title.split(SENTENCE_SPLIT_RE).filter((s) => s.trim());
      currentOpt = {
        label: `אופציה ${optMatch[1]}`,
        title: titleSentences[0] || title,
        details: titleSentences.slice(1),
      };
      options.push(currentOpt);
    } else if (currentOpt) {
      const cleaned = line.replace(DETAIL_BULLET_RE, '');
      const sentences = cleaned.split(SENTENCE_SPLIT_RE).filter((s) => s.trim());
      if (sentences.length > 1) {
        for (const s of sentences) currentOpt.details.push(s.trim());
      } else {
        currentOpt.details.push(cleaned);
      }
    } else {
      plainLines.push(line);
    }
  }

  return { options, plainLines };
}
