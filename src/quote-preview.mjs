/**
 * On-screen picture of a quote, contract or work order in one document template.
 * Prints the same sections, in the same order and from the same clause rules, as the Word
 * document built in generate-quote.mjs. Runs in Node.js and in the browser.
 */
import { parseServiceDetails, stripBullet, isOptionMetaLine } from './shared/doc-skills/service-options.mjs';
import { resolveClauses, getCategoryTexts } from './shared/clause-resolver.mjs';
import { CLAUSE_SECTIONS, formatDocDate, resolveDocTemplate, showsClauseSection } from './shared/doc-templates.mjs';

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const formatPrice = (n) => (typeof n === 'number' ? n : 0).toLocaleString('he-IL') + ' ₪';
const sumItems = (items) => items.reduce((sum, i) => sum + (i.quantity || 1) * (i.unitPrice || 0), 0);
const linesOf = (text) => String(text || '').split('\n').filter(l => l.trim());

function templateCss(t) {
  const heading = {
    bar: 'border-inline-start:3px solid var(--accent);padding-inline-start:8px;',
    band: `background:#${t.band};padding:4px 10px;`,
    numbered: 'text-decoration:underline;',
    dash: 'font-weight:400;',
    plain: '',
  }[t.headingStyle];
  const table = {
    rules: '.doc-table th,.doc-table td{border-bottom:1px solid var(--line)} .doc-table thead th{background:var(--soft);color:var(--accent)}',
    grid: `.doc-table th,.doc-table td{border:1px solid var(--line)} .doc-table thead th{background:${t.band ? '#' + t.band : 'transparent'};color:var(--accent)}`,
    striped: '.doc-table thead th{color:var(--muted);border-bottom:1px solid var(--line)} .doc-table tbody tr:nth-child(odd) td{background:var(--soft)}',
    open: '.doc-table thead th,.doc-table td.quiet{color:var(--muted)} .doc-table tfoot td{border-top:1px solid var(--line)}',
  }[t.tableStyle];
  const parties = {
    panel: 'padding:12px 14px;',
    grid: 'background:var(--soft);border:1px solid var(--line);padding:10px;text-align:center;',
    plain: '',
  }[t.partiesStyle];
  const light = t.font === 'Heebo Light';
  return `<style>
.doc-preview{--accent:#${t.accent};--ink:#${t.ink};--muted:#${t.muted};--soft:#${t.soft};--line:#${t.line};
  font-family:'Heebo',Arial,sans-serif;font-weight:${light ? 300 : 400};font-size:${t.body}pt;line-height:1.6;color:var(--ink);
  background:#${t.page || 'FFFFFF'};max-width:210mm;min-height:297mm;margin:0 auto;padding:20mm 23mm;box-sizing:border-box;box-shadow:0 1px 6px rgba(0,0,0,.1)}
.doc-preview p,.doc-preview ul{margin:0}
.doc-header{${t.numbered ? 'text-align:center;' : ''}padding-bottom:10px;margin-bottom:14px;${t.headingStyle === 'dash' ? '' : `border-bottom:${{ clear: 2, professional: 3 }[t.key] || 1}px solid ${t.key === 'standard' ? 'var(--line)' : 'var(--accent)'};`}}
.doc-title{margin:0;font-size:${t.title}pt;line-height:1.25;font-weight:${light ? 300 : 700};color:var(--accent)}
.doc-date,.doc-party small,.doc-sig-label,.doc-footer{color:var(--muted);font-size:9pt}
.doc-section{margin-top:${Math.round(t.before / 15)}px}
.doc-section-header{font-size:${t.heading}pt;font-weight:700;color:var(--accent);margin:0 0 ${Math.round(t.after / 15)}px;${heading}}
.doc-parties{display:grid;${t.partiesStyle === 'panel' ? 'background:var(--soft);border-radius:8px;' : ''}grid-template-columns:1fr 1fr;gap:${t.partiesStyle === 'plain' ? '24px' : '0'}}
.doc-party{${parties}} .doc-party p:nth-of-type(1){font-weight:${light ? 500 : 700}}
.doc-list{padding-inline-start:20px;list-style:${t.numbered ? 'none' : 'disc'}} .doc-list.numbered{padding:0} .doc-list li{margin-bottom:3px}
.doc-table{width:100%;border-collapse:collapse;margin-bottom:6px} .doc-table th,.doc-table td{padding:6px 8px;text-align:start;vertical-align:top}
.doc-table thead th,.doc-table tfoot td{font-weight:${light ? 500 : 700}}
${table}
.doc-party+.doc-party{${t.partiesStyle === 'grid' ? 'border-inline-start:0;' : ''}} 
.doc-option-label{font-weight:700;margin:12px 0 6px !important}
.doc-payments{display:flex;margin-bottom:8px} .doc-payments>div{flex:1;border:1px solid var(--line);padding:8px 12px} .doc-payments>div+div{border-inline-start:0} .doc-payments span{color:var(--muted)}
.doc-signature,.doc-approval{margin-top:28px;break-inside:avoid;text-align:center} .doc-signature-title{font-weight:700}
.doc-sig-row{display:flex;gap:40px;margin-top:34px} .doc-sig-row>div{flex:1} .doc-sig-line{border-bottom:1px solid var(--muted);margin:0 15% 6px}
.doc-footer{margin-top:28px;padding-top:8px;border-top:1px solid var(--line);text-align:end}
</style>`;
}

/**
 * @param {Object} data - same shape as generateDocument() receives, already through processDocData()
 * @param {Object|null} clausesDb
 */
export function renderQuotePreview(data, clausesDb) {
  const {
    clientName = '', clientCompany = '', documentType = 'quote', projectDescription = '', serviceDetails = '',
    pricingItems = [], paymentTerms = { type: 'two', installments: [] }, timeline = '', generalNotes = '',
    serviceType = '', selectedClauses = null, clauseEdits = {}, userProfile = {},
  } = data;
  const t = resolveDocTemplate(data.docTemplate, userProfile.docTemplate);
  const resolved = resolveClauses(clausesDb, {
    documentType, serviceType, selectedClauses, clauseEdits, language: userProfile.language || 'he',
  });
  const clauseTexts = (key) => getCategoryTexts(resolved, key);

  let section = 0;
  let clause = 0;
  const head = (title) => {
    section += 1;
    clause = 0;
    const lead = t.numbered ? `${section}. ` : t.headingStyle === 'dash' ? '— ' : '';
    return `<h2 class="doc-section-header">${lead}${esc(title)}</h2>`;
  };
  const list = (lines) => lines.length === 0 ? '' : `<ul class="doc-list doc-dash-list${t.numbered ? ' numbered' : ''}">${lines.map(l => {
    clause += 1;
    return `<li>${t.numbered ? `${section}.${clause} ` : ''}${esc(stripBullet(l))}</li>`;
  }).join('')}</ul>`;
  const parts = [templateCss(t), `<div class="doc-preview" data-doc-template="${t.key}" dir="rtl">`];
  const add = (title, build) => {
    const heading = head(title);
    parts.push(`<div class="doc-section">${heading}${build()}</div>`);
  };

  // Header and parties
  const titles = { quote: 'הצעת מחיר', contract: 'חוזה עבודה', workOrder: 'הזמנת עבודה' };
  const supplierLine = [userProfile.name || userProfile.nameEn, userProfile.title].filter(Boolean).join(' · ');
  parts.push(`<header class="doc-header"><h1 class="doc-title">${titles[documentType] || titles.quote}</h1>`
    + `<p class="doc-date">${esc([`תאריך ${formatDocDate(data.date || data.documentDate)}`, supplierLine].filter(Boolean).join(' · '))}</p></header>`);
  const party = (label, lines) => `<div class="doc-party"><small>${label}</small>${lines.filter(Boolean).map(l => `<p><bdi>${esc(l)}</bdi></p>`).join('')}</div>`;
  const parties = `<div class="doc-parties">${party('מאת', [userProfile.nameEn || userProfile.name, userProfile.company, userProfile.title, userProfile.email])}${party('לכבוד', [clientName, clientCompany])}</div>`;
  if (t.numbered) add('הצדדים', () => parties); else parts.push(parties);

  if (projectDescription) {
    const lines = linesOf(projectDescription);
    add('תיאור הפרויקט', () => t.numbered && lines.length > 1 ? list(lines) : lines.map(l => `<p class="doc-paragraph">${esc(l)}</p>`).join(''));
  }

  if (serviceDetails) {
    add('פירוט השירות', () => {
      const { options, plainLines } = parseServiceDetails(serviceDetails);
      const lines = plainLines.filter(l => !(options.length > 0 && isOptionMetaLine(l)));
      const html = lines.map(l => t.numbered || /^[•-]/.test(l) ? list([l]) : `<p class="doc-paragraph">${esc(l)}</p>`).join('');
      if (options.length === 0) return html;
      return `${html}<table class="doc-table doc-options-table"><thead><tr><th style="width:20%">אופציה</th><th>פירוט</th></tr></thead><tbody>${options.map(o =>
        `<tr><td><b>${esc(o.label)}</b></td><td>${o.title ? `<b>${esc(o.title)}</b>` : ''}${o.details.length ? `<ul class="doc-list" style="list-style:disc">${o.details.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}</td></tr>`).join('')}</tbody></table>`;
    });
  }

  const pricingTable = (items) => `<table class="doc-table doc-pricing-table">
<thead><tr><th style="width:45%">פירוט</th><th style="width:15%">כמות</th><th style="width:20%">מחיר ליחידה</th><th style="width:20%">סה"כ</th></tr></thead>
<tbody>${items.map(i => `<tr><td>${esc(i.description)}</td><td class="quiet">${esc(i.quantity || 1)}</td><td class="quiet">${formatPrice(i.unitPrice)}</td><td>${formatPrice((i.quantity || 1) * (i.unitPrice || 0))}</td></tr>`).join('')}</tbody>
<tfoot><tr><td colspan="3">סה"כ לפני מע"מ</td><td>${formatPrice(sumItems(items))}</td></tr></tfoot></table>`;
  const optionOf = (i) => i.option != null ? String(i.option).trim() : '';
  const shared = pricingItems.filter(i => !optionOf(i));
  const groups = {};
  for (const i of pricingItems) if (optionOf(i)) (groups[optionOf(i)] ||= []).push(i);
  const optionKeys = Object.keys(groups);
  if (pricingItems.length > 0) {
    add('עלות', () => optionKeys.length === 0 ? pricingTable(pricingItems)
      : (shared.length ? pricingTable(shared) : '') + optionKeys.map(key => {
        const first = groups[key][0]?.description;
        return `<p class="doc-option-label">${esc(`אופציה ${key}${first ? ` — ${first}` : ''}`)}</p>${pricingTable([...shared, ...groups[key]])}`;
      }).join(''));
  }

  if (timeline) add('לוחות זמנים', () => list(linesOf(timeline)));

  if (paymentTerms?.installments?.length > 0) {
    add('תמורה ותנאי תשלום', () => {
      const installs = paymentTerms.installments;
      const totals = optionKeys.length
        ? optionKeys.map(key => ({ label: `אופציה ${key}`, total: sumItems(groups[key]) + sumItems(shared) }))
        : [{ label: null, total: sumItems(pricingItems) }];
      const cards = totals.map(({ label, total }) => {
        const amount = (i) => total > 0 ? `${formatPrice(Math.round(total * i.percentage / 100))} + מע"מ` : '';
        const title = label && totals.length > 1 ? `<p class="doc-option-label">${esc(label)}</p>` : '';
        if (t.numbered) return title + list(installs.map(i => `${i.percentage}% – ${i.description}${amount(i) ? ` בסך של ${amount(i)}` : ''}`));
        return `${title}<div class="doc-payments">${installs.map(i => `<div><b>${esc(i.percentage)}%</b> ${esc(i.description)}${amount(i) ? `<br><span>${amount(i)}</span>` : ''}</div>`).join('')}</div>`;
      }).join('');
      const invoice = selectedClauses?.includes('payment-invoice') ? [] : ['לאחר קבלת התשלום המלא תישלח חשבונית מס.'];
      return cards + list([...clauseTexts('paymentTerms'), ...invoice]);
    });
  }

  let notes = linesOf(generalNotes);
  if (notes.length === 1 && notes[0].includes('. ')) {
    notes = notes[0].split(/\.\s+/).filter(l => l.trim()).map(l => l.endsWith('.') ? l : l + '.');
  }
  if (notes.length > 0) add('הערות כלליות', () => list(notes));

  for (const { key, title } of CLAUSE_SECTIONS) {
    const texts = showsClauseSection(t, documentType, key) ? clauseTexts(key) : [];
    if (texts.length > 0) add(title, () => list(texts));
  }

  // Full signature block for contracts and work orders, one line for each side on a quote
  const signRow = (labels) => `<div class="doc-sig-row">${labels.map(l => `<div><div class="doc-sig-line"></div><div class="doc-sig-label">${l}</div></div>`).join('')}</div>`;
  if (t.numbered) parts.push(`<div class="doc-section">${head('חתימות')}</div>`);
  if (data._sectionFlags?.showSignature) {
    const binding = selectedClauses?.includes('general-signature-binding') ? ''
      : '<p class="doc-signature-title">חתימה על מסמך זה מהווה אישור והתחייבות לכל הרשום לעיל</p>';
    parts.push(`<div class="doc-signature">${binding}${signRow(['שם הלקוח', 'חתימה וחותמת', 'תאריך'])}${signRow(['שם מבצע העבודה', 'חתימה וחותמת', 'תאריך'])}</div>`);
  } else {
    parts.push(`<div class="doc-approval">${signRow(['הלקוח', 'הספק'])}</div>`);
  }

  const contact = [userProfile.email, userProfile.website, userProfile.phone].filter(Boolean).join(' | ');
  parts.push(`<div class="doc-footer"><b>${esc(supplierLine)}</b><br><bdi dir="ltr">${esc(contact)}</bdi></div>`, '</div>');
  return parts.join('\n');
}
