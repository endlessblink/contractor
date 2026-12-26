/**
 * Document templates (TASK-026..031): one look per key, shared by the Word generator,
 * the HTML preview and the picker in the page. Colours are hex without "#", sizes in points.
 *
 * A template changes how a document looks, never what the person wrote. The only thing one leaves out
 * is legal clause sections, and only where `legalInQuotes` is false and the document is a quote.
 */

export const DEFAULT_DOC_TEMPLATE = 'standard';

export const DOC_TEMPLATES = [
  {
    key: 'standard', name: 'סטנדרטי', description: 'מאוזן, כותרות עם פס צד.',
    accent: '0F6674', ink: '1A1D23', muted: '6B7280', soft: 'F1F7F8', line: 'E5E7EB', page: null,
    font: 'Heebo', body: 10.5, title: 20, heading: 11.5, before: 240, after: 100,
    headingStyle: 'bar', tableStyle: 'rules', partiesStyle: 'panel', numbered: false, legalInQuotes: true,
  },
  {
    key: 'clear', name: 'בהיר', description: 'קצר וצפוף. בהצעת מחיר, בלי סעיפים משפטיים.',
    accent: '2563EB', ink: '1F2937', muted: '6B7280', soft: 'F3F6FD', line: 'E5E7EB', page: null,
    font: 'Heebo', body: 10.5, title: 20, heading: 10.5, before: 150, after: 70,
    headingStyle: 'plain', tableStyle: 'striped', partiesStyle: 'plain', numbered: false, legalInQuotes: false,
  },
  {
    key: 'professional', name: 'מקצועי', description: 'כותרות על רקע כחול, טבלאות עם מסגרת מלאה.',
    accent: '1E3A5F', ink: '1A1D23', muted: '5B6575', soft: 'EEF4FA', line: 'C9D3DE', page: null,
    font: 'Heebo', body: 10.5, title: 20, heading: 11.5, before: 240, after: 120,
    headingStyle: 'band', band: 'D6E4F0', tableStyle: 'grid', partiesStyle: 'grid', numbered: false, legalInQuotes: true,
  },
  {
    key: 'creative', name: 'יצירתי', description: 'רגוע ואוורירי, טבלה בלי קווים.',
    accent: 'C0614B', ink: '2B2622', muted: '756B63', soft: 'FAFAF8', line: 'E4DDD6', page: 'FAFAF8',
    font: 'Heebo Light', body: 10.5, title: 25, heading: 13.5, before: 330, after: 120,
    headingStyle: 'dash', tableStyle: 'open', partiesStyle: 'plain', numbered: false, legalInQuotes: true,
  },
  {
    key: 'legal', name: 'משפטי', description: 'בלי צבע, סעיפים ממוספרים וחתימה רשמית.',
    accent: '111111', ink: '111111', muted: '444444', soft: 'FFFFFF', line: '888888', page: null,
    font: 'Heebo', body: 10, title: 19, heading: 10.5, before: 140, after: 60,
    headingStyle: 'numbered', tableStyle: 'grid', partiesStyle: 'plain', numbered: true, legalInQuotes: true,
  },
];

/** The document's own choice, then the default from the settings, then the standard look. */
export function resolveDocTemplate(...keys) {
  for (const key of keys) {
    const found = DOC_TEMPLATES.find(t => t.key === key);
    if (found) return found;
  }
  return DOC_TEMPLATES.find(t => t.key === DEFAULT_DOC_TEMPLATE);
}

/** Terms every quote needs (validity, VAT) stay even where the legal sections are left out. */
export function showsClauseSection(template, documentType, categoryKey) {
  return template.legalInQuotes || documentType !== 'quote' || categoryKey === 'generalTerms';
}

/** Legal sections in the order they are printed. */
export const CLAUSE_SECTIONS = [
  { key: 'clientObligations', title: 'התחייבויות הלקוח' },
  { key: 'earlyTermination', title: 'הפסקת עבודה מוקדמת' },
  { key: 'revisions', title: 'תיקונים והערות' },
  { key: 'deliveryProcess', title: 'תהליך סיום ומסירה' },
  { key: 'intellectualProperty', title: 'קניין רוחני, רישוי ואחריות' },
  { key: 'aiDisclaimers', title: 'הצהרות לקוח (AI גנרטיבי)' },
  { key: 'warrantyAndCompletion', title: 'הגדרת "סיום" ותקופת אחריות' },
  { key: 'commercialResponsibility', title: 'אחריות לשימוש מסחרי' },
  { key: 'confidentiality', title: 'סודיות' },
  { key: 'projectTermination', title: 'סיום הפרויקט' },
  { key: 'generalTerms', title: 'תנאים כלליים' },
];

/** A date from the form (2026-12-26) as it is written in a document; any other text stays as is. */
export function formatDocDate(value) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (iso) return `${Number(iso[3])}.${Number(iso[2])}.${iso[1]}`;
  if (value) return String(value);
  const now = new Date();
  return `${now.getDate()}.${now.getMonth() + 1}.${now.getFullYear()}`;
}
