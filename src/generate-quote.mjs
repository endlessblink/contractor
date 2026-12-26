import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  TableRow,
  BorderStyle,
  Footer,
  ImageRun,
  convertInchesToTwip,
  AlignmentType,
  VerticalAlign,
  LevelFormat,
} from "docx";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { IS_PKG, resolveData } from "./app-paths.mjs";
import { processDocData } from "./shared/doc-skills/index.mjs";
import { resolveClauses, getCategoryTexts } from "./shared/clause-resolver.mjs";
import { parseServiceDetails, stripBullet, isOptionMetaLine } from "./shared/doc-skills/service-options.mjs";
import { CLAUSE_SECTIONS, formatDocDate, resolveDocTemplate, showsClauseSection } from "./shared/doc-templates.mjs";
import { createQuoteKit } from "./quote-kit.mjs";

// ─── Constants ───────────────────────────────────────────────────────────────

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROJECT_DIR = path.resolve(__dirname, "..");
const DEFAULT_LOGO_PATH = path.join(PROJECT_DIR, "assets", "logo.png");

// Read intrinsic pixel dimensions from a PNG or JPEG buffer (no deps).
// Returns { width, height } or null if it can't be parsed.
export function readImageSize(buf) {
  if (!buf || buf.length < 24) return null;
  // PNG: 8-byte signature, then IHDR with width@16 / height@20 (big-endian)
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG: scan SOFn markers for height/width
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let off = 2;
    while (off + 9 < buf.length) {
      if (buf[off] !== 0xff) { off++; continue; }
      const marker = buf[off + 1];
      // SOF0..SOF15 (excluding DHT/DRI/etc.) carry frame dimensions
      if (marker >= 0xc0 && marker <= 0xcf &&
          marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: buf.readUInt16BE(off + 5), width: buf.readUInt16BE(off + 7) };
      }
      off += 2 + buf.readUInt16BE(off + 2);
    }
  }
  return null;
}

// Scale image dimensions to fit within a square box while preserving aspect ratio.
export function fitLogo(buf, box) {
  const size = readImageSize(buf);
  if (!size || !size.width || !size.height) return { width: box, height: box };
  const scale = Math.min(box / size.width, box / size.height);
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };
}

const FONT = "Heebo";
const FONT_OBJ = { ascii: FONT, cs: FONT, eastAsia: FONT, hAnsi: FONT };

const BODY_SIZE = "11pt";
const SMALL_SIZE = "9pt";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Create an RTL TextRun with consistent defaults. */
function rtlRun(text, opts = {}) {
  return new TextRun({
    text,
    rightToLeft: true,
    font: FONT_OBJ,
    size: BODY_SIZE,
    language: { value: "he-IL", bidirectional: "he-IL" },
    ...opts,
  });
}

/** Create an RTL paragraph with consistent defaults. */
function rtlParagraph(children, opts = {}) {
  const childArray = Array.isArray(children) ? children : [children];
  return new Paragraph({
    bidirectional: true,
    children: childArray,
    spacing: { after: 120 },
    ...opts,
  });
}

/**
 * Get direction-aware helpers based on language.
 * @param {string} language - 'he' for RTL Hebrew, 'en' for LTR English
 */
function getDirectionHelpers(language = 'he') {
  const isRTL = language === 'he';
  const lang = isRTL ? { value: 'he-IL', bidirectional: 'he-IL' } : { value: 'en-US' };

  function dirRun(text, opts = {}) {
    return new TextRun({
      text,
      rightToLeft: isRTL,
      font: FONT_OBJ,
      size: BODY_SIZE,
      language: lang,
      ...opts,
    });
  }

  function dirParagraph(children, opts = {}) {
    const childArray = Array.isArray(children) ? children : [children];
    return new Paragraph({
      bidirectional: isRTL,
      children: childArray,
      spacing: { after: 120 },
      ...opts,
    });
  }

  return { isRTL, dirRun, dirParagraph };
}


function ltrRun(text, opts = {}) {
  return new TextRun({
    text,
    rightToLeft: false,
    font: FONT_OBJ,
    size: BODY_SIZE,
    language: { value: 'en-US' },
    ...opts,
  });
}

/** Create a bullet-style paragraph using native DOCX numbering */
function dashParagraph(text) {
  return new Paragraph({
    bidirectional: true,
    bidi: true,
    spacing: { after: 80 },
    alignment: AlignmentType.BOTH,
    numbering: { reference: "bullet-list", level: 0 },
    children: [rtlRun(stripBullet(text))],
  });
}

function normalizeArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string' && value.trim()) return value.split('\n').map(v => v.trim()).filter(Boolean);
  return [];
}

function cvSectionHeader(text) {
  return new Paragraph({
    bidirectional: true,
    spacing: { before: 260, after: 120 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 6, color: '0F6674', space: 4 },
    },
    children: [rtlRun(text, {
      bold: true,
      boldComplexScript: true,
      size: '13pt',
      sizeComplexScript: '13pt',
      color: '0F6674',
    })],
  });
}

function cvRoleParagraph(item) {
  const parts = [item.title, item.organization].filter(Boolean).join(' — ');
  const dates = item.dates || item.date || '';
  const label = dates ? `${parts}   ${dates}` : parts;
  return rtlParagraph([rtlRun(label, {
    bold: true,
    boldComplexScript: true,
    size: '11.5pt',
    sizeComplexScript: '11.5pt',
  })], { spacing: { before: 120, after: 60 } });
}

function buildCvFallbackSections(data) {
  const sections = [];
  const timeline = normalizeArray(data.timeline);
  const notes = normalizeArray(data.notes);

  if (timeline.length > 0) {
    sections.push({ title: 'ניסיון / ציר זמן', items: timeline });
  }
  if (notes.length > 0) {
    sections.push({ title: 'מידע נוסף', items: notes });
  }

  return sections;
}

async function generateCvDocument(data) {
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

  const children = [];

  children.push(rtlParagraph([rtlRun(fullName, {
    bold: true,
    boldComplexScript: true,
    size: '26pt',
    sizeComplexScript: '26pt',
    color: '111827',
  })], { alignment: AlignmentType.CENTER, spacing: { after: 40 } }));

  if (headline || location) {
    children.push(rtlParagraph([rtlRun([headline, location].filter(Boolean).join(' · '), {
      size: '12.5pt',
      sizeComplexScript: '12.5pt',
      color: '374151',
    })], { alignment: AlignmentType.CENTER, spacing: { after: 80 } }));
  }

  const contactParts = [phone, email, website, ...links.map(link => link.url ? `${link.label || ''}: ${link.url}`.trim() : link.label).filter(Boolean)];
  if (contactParts.length > 0) {
    const contactRuns = [];
    contactParts.forEach((part, index) => {
      if (index > 0) contactRuns.push(rtlRun('  ·  ', { color: '6B7280' }));
      contactRuns.push(ltrRun(part, { size: '9.5pt', sizeComplexScript: '9.5pt', color: '374151' }));
    });
    children.push(rtlParagraph(contactRuns, { alignment: AlignmentType.CENTER, spacing: { after: 260 } }));
  }

  if (profile) {
    children.push(cvSectionHeader('פרופיל'));
    children.push(rtlParagraph([rtlRun(profile)], { spacing: { after: 120 }, alignment: AlignmentType.BOTH }));
  }

  for (const section of [...sections, ...fallbackSections]) {
    if (!section || !section.title) continue;
    children.push(cvSectionHeader(section.title));
    for (const item of normalizeArray(section.items)) {
      if (typeof item === 'string') {
        children.push(dashParagraph(item));
        continue;
      }
      children.push(cvRoleParagraph(item));
      for (const bullet of normalizeArray(item.bullets || item.details || item.description)) {
        children.push(dashParagraph(bullet));
      }
    }
  }

  const skills = normalizeArray(cv.skills);
  if (skills.length > 0) {
    children.push(cvSectionHeader('כישורים וכלים'));
    for (const skillGroup of skills) {
      if (typeof skillGroup === 'string') {
        children.push(dashParagraph(skillGroup));
        continue;
      }
      const items = normalizeArray(skillGroup.items).join(', ');
      const line = [skillGroup.category, items].filter(Boolean).join(' — ');
      if (line) children.push(dashParagraph(line));
    }
  }

  const languages = normalizeArray(cv.languages);
  if (languages.length > 0) {
    children.push(cvSectionHeader('שפות'));
    languages.forEach(language => children.push(dashParagraph(language)));
  }

  const doc = new Document({
    numbering: {
      config: [{
        reference: 'bullet-list',
        levels: [{
          level: 0,
          format: LevelFormat.BULLET,
          text: '\u2022',
          alignment: AlignmentType.RIGHT,
          style: {
            paragraph: { indent: { left: convertInchesToTwip(0.25), hanging: convertInchesToTwip(0.18) } },
            run: { font: FONT_OBJ },
          },
        }],
      }],
    },
    styles: {
      default: {
        document: {
          run: {
            font: FONT_OBJ,
            size: BODY_SIZE,
            rightToLeft: true,
            language: { value: 'he-IL', bidirectional: 'he-IL' },
          },
          paragraph: { bidirectional: true },
        },
      },
    },
    sections: [{
      properties: {
        page: {
          margin: {
            top: convertInchesToTwip(0.55),
            bottom: convertInchesToTwip(0.6),
            left: convertInchesToTwip(0.7),
            right: convertInchesToTwip(0.7),
          },
        },
      },
      children,
    }],
  });

  return Packer.toBuffer(doc);
}

// ─── Document Builder ─────────────────────────────────────────────────────────

/**
 * Generate a DOCX document from the provided data.
 * @param {Object} data - Document data
 * @returns {Promise<Buffer>} DOCX file as a Buffer
 */
export async function generateDocument(data) {
  // Resolve the clauses database BEFORE the doc-skills pipeline so skills
  // (e.g. dedupe-notes) can reconcile notes against the resolved clauses.
  // CRITICAL: this MUST be the same DB the server/UI use to build the clause
  // selector and the selectedClauses whitelist — otherwise clause IDs won't
  // match and every selected clause gets filtered out. Prefer a DB the caller
  // passed in (server passes its loaded clausesDb), then the active user-data
  // DB (resolveData), and only then the bundled copy as a last resort.
  let clausesDb = data._clausesDb || null;
  if (!clausesDb) {
    const candidates = [
      path.join(PROJECT_DIR, 'knowledge', 'clauses-db.json'),
      resolveData('knowledge', 'clauses-db.json'),
    ];
    for (const dbPath of candidates) {
      try { clausesDb = JSON.parse(fs.readFileSync(dbPath, 'utf-8')); break; } catch { /* try next */ }
    }
  }
  data._clausesDb = clausesDb;

  // Run doc-skills pipeline to clean/transform data before rendering
  processDocData(data);

  if (data.documentType === 'cv') {
    return generateCvDocument(data);
  }

  const {
    clientName = "",
    clientCompany = "",
    documentType = "quote",
    projectDescription = "",
    serviceDetails = "",
    pricingItems = [],
    paymentTerms = { type: "two", installments: [] },
    timeline = "",
    generalNotes = "",
    serviceType = "",
    selectedClauses = null,
    clauseEdits = {},
    userProfile = {},
  } = data;

  const language = userProfile.language || 'he';
  const tpl = resolveDocTemplate(data.docTemplate, userProfile.docTemplate);
  const kit = createQuoteKit(tpl);
  const { run, paragraph, gap, heading, item, cell, table, rowStyle, headRow } = kit;
  const flat = { spacing: { after: 0 } };
  const toLeft = { alignment: AlignmentType.END }; // the far side of a right-to-left line
  const centred = { alignment: AlignmentType.CENTER };

  // clausesDb was loaded at the top of generateDocument (before the doc-skills
  // pipeline) and attached as data._clausesDb.

  // Resolve the effective clauses once via the shared resolver.
  const resolvedClauses = resolveClauses(clausesDb, {
    documentType, serviceType, selectedClauses, clauseEdits, language,
  });
  const getClauseTexts = (categoryKey) => getCategoryTexts(resolvedClauses, categoryKey);

  const logoPath = userProfile.logoPath
    ? (path.isAbsolute(userProfile.logoPath) ? userProfile.logoPath : path.join(PROJECT_DIR, 'data', userProfile.logoPath))
    : DEFAULT_LOGO_PATH;
  let logoBuffer;
  try {
    logoBuffer = fs.readFileSync(logoPath);
  } catch {
    logoBuffer = fs.existsSync(DEFAULT_LOGO_PATH) ? fs.readFileSync(DEFAULT_LOGO_PATH) : null;
  }

  const titleMap = { quote: "הצעת מחיר", contract: "חוזה עבודה", workOrder: "הזמנת עבודה" };
  const docTitle = titleMap[documentType] || "הצעת מחיר";
  const today = formatDocDate(data.date || data.documentDate);
  const supplierName = userProfile.nameEn || userProfile.name || '';
  const supplierLine = [userProfile.name || userProfile.nameEn, userProfile.title].filter(Boolean).join(' · ');
  const formatPrice = (n) => n.toLocaleString("he-IL") + " ₪";
  const sumItems = (items) => items.reduce((sum, i) => sum + (i.quantity || 1) * (i.unitPrice || 0), 0);

  const bodyChildren = [];

  // ── Header ──
  const titleRun = run(docTitle, {
    pt: tpl.title, bold: tpl.headingStyle !== 'dash', color: tpl.accent,
  });
  const small = (text, opts = {}) => run(text, { pt: 9, color: tpl.muted, ...opts });
  if (tpl.numbered) {
    bodyChildren.push(
      paragraph([titleRun], { ...centred, spacing: { after: 40 } }),
      paragraph([small([`תאריך ${today}`, supplierLine].filter(Boolean).join('  ·  '))], {
        ...centred, spacing: { after: 120 }, border: { bottom: { ...kit.line, color: tpl.accent, space: 6 } },
      }),
    );
  } else {
    const rule = { standard: kit.line, clear: kit.strong, professional: { ...kit.strong, size: 18 } }[tpl.key];
    // Plain paragraphs, not a table: some word processors ignore right-to-left tables,
    // and the title must open the page on the right everywhere.
    bodyChildren.push(
      paragraph([titleRun], { spacing: { after: 20 } }),
      paragraph([small([`תאריך ${today}`, supplierLine].filter(Boolean).join('   ·   '))], {
        spacing: { after: 160 }, ...(rule ? { border: { bottom: { ...rule, space: 8 } } } : {}),
      }),
    );
  }

  // ── From / To ──
  if (tpl.numbered) bodyChildren.push(heading("הצדדים"));
  const party = (label, lines) => {
    const align = tpl.partiesStyle === 'grid' ? centred : {};
    return [
      paragraph([small(label)], { ...align, spacing: { after: 20 } }),
      ...lines.filter(l => l.text).map((l, i) => paragraph(
        [run(l.text, { bold: i === 0, rtl: !l.ltr })], { ...align, spacing: { after: 20 } })),
    ];
  };
  const partyStyle = {
    grid: { borders: { top: kit.line, bottom: kit.line, left: kit.line, right: kit.line }, shade: tpl.soft },
    panel: { shade: tpl.soft, margins: { top: 140, bottom: 120, left: 180, right: 180 } },
    plain: { margins: { top: 20, bottom: 20, left: 0, right: 0 } },
  }[tpl.partiesStyle];
  bodyChildren.push(table([new TableRow({
    cantSplit: true,
    children: [
      cell(party('מאת', [
        { text: supplierName }, { text: userProfile.company }, { text: userProfile.title },
        { text: userProfile.email, ltr: true },
      ]), { width: 50, verticalAlign: VerticalAlign.TOP, ...partyStyle }),
      cell(party('לכבוד', [{ text: clientName }, { text: clientCompany }]),
        { width: 50, verticalAlign: VerticalAlign.TOP, ...partyStyle }),
    ],
  })], [5000, 5000]), gap(0));

  // ── Project description ──
  if (projectDescription) {
    bodyChildren.push(heading("תיאור הפרויקט"));
    const lines = projectDescription.split("\n").filter(l => l.trim());
    lines.forEach(l => bodyChildren.push(tpl.numbered && lines.length > 1 ? item(l) : paragraph([run(l)])));
  }

  // ── Service details ──
  if (serviceDetails) {
    bodyChildren.push(heading("פירוט השירות"));
    // Parse lines into options and plain text (shared with the HTML preview)
    const { options, plainLines } = parseServiceDetails(serviceDetails);

    // Plain lines first (skip meta-sentences about options when an options table follows)
    for (const line of plainLines) {
      if (options.length > 0 && isOptionMetaLine(line)) continue;
      const bulleted = line.startsWith("•") || line.startsWith("-");
      bodyChildren.push(bulleted || tpl.numbered ? item(line) : paragraph([run(line)], { spacing: { after: 60 } }));
    }

    if (options.length > 0) {
      const widths = [20, 80];
      bodyChildren.push(table([
        headRow(["אופציה", "פירוט"], widths),
        ...options.map((opt, i) => {
          const style = { ...rowStyle('body', i), verticalAlign: VerticalAlign.TOP };
          const description = [
            ...(opt.title ? [paragraph([run(opt.title, { bold: true })], { spacing: { after: 60 } })] : []),
            ...opt.details.map(detail => paragraph([run(detail)], {
              spacing: { after: 50 }, numbering: { reference: "bullet-list", level: 0 },
            })),
          ];
          return new TableRow({
            cantSplit: true,
            children: [
              cell(opt.label, { ...style, width: widths[0], bold: true }),
              cell(description.length ? description : '', { ...style, width: widths[1] }),
            ],
          });
        }),
      ], [2000, 8000]), gap(0));
    }
  }

  // ── Pricing ──
  function buildPricingTable(items) {
    const widths = [45, 15, 20, 20];
    const foot = rowStyle('foot');
    const quiet = tpl.tableStyle === 'open' ? { color: tpl.muted } : {};
    return table([
      headRow(["פירוט", "כמות", "מחיר ליחידה", 'סה"כ'], widths),
      ...items.map((entry, i) => {
        const style = rowStyle('body', i);
        return new TableRow({
          cantSplit: true,
          children: [
            cell(entry.description || "", { ...style, width: widths[0] }),
            cell(String(entry.quantity || 1), { ...style, ...quiet, width: widths[1] }),
            cell(formatPrice(entry.unitPrice || 0), { ...style, ...quiet, width: widths[2] }),
            cell(formatPrice((entry.quantity || 1) * (entry.unitPrice || 0)), { ...style, width: widths[3] }),
          ],
        });
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cell('סה"כ לפני מע"מ', { ...foot, width: 80, columnSpan: 3, bold: true }),
          cell(formatPrice(sumItems(items)), { ...foot, width: widths[3], bold: true }),
        ],
      }),
    ], [4500, 1500, 2000, 2000]);
  }

  const optionOf = (entry) => entry.option != null ? String(entry.option).trim() : "";
  const sharedItems = pricingItems.filter(entry => !optionOf(entry));
  const optionGroups = {}; // { "1": [...], "2": [...] }
  for (const entry of pricingItems) {
    const opt = optionOf(entry);
    if (opt) (optionGroups[opt] ||= []).push(entry);
  }
  const hasOptions = Object.keys(optionGroups).length > 0;

  if (pricingItems.length > 0) {
    bodyChildren.push(heading("עלות"));
    if (hasOptions) {
      if (sharedItems.length > 0) bodyChildren.push(buildPricingTable(sharedItems), gap());
      for (const [optKey, optItems] of Object.entries(optionGroups)) {
        const firstDesc = optItems[0]?.description || "";
        bodyChildren.push(
          paragraph([run(firstDesc ? `אופציה ${optKey} — ${firstDesc}` : `אופציה ${optKey}`, { bold: true, pt: tpl.body + 1 })],
            { keepNext: true, spacing: { before: 160, after: 80 } }),
          // Shared items are part of every option, so each subtotal is complete
          buildPricingTable([...sharedItems, ...optItems]), gap(),
        );
      }
    } else {
      bodyChildren.push(buildPricingTable(pricingItems), gap(0));
    }
  }

  // ── Timeline ──
  if (timeline) {
    bodyChildren.push(heading("לוחות זמנים"));
    timeline.split("\n").filter(l => l.trim()).forEach(l => bodyChildren.push(item(l)));
  }

  // ── Payment terms ──
  if (paymentTerms?.installments?.length > 0) {
    bodyChildren.push(heading("תמורה ותנאי תשלום"));
    const installs = paymentTerms.installments;
    const totals = hasOptions
      ? Object.entries(optionGroups).map(([key, items]) => ({ label: `אופציה ${key}`, total: sumItems(items) + sumItems(sharedItems) }))
      : [{ label: null, total: sumItems(pricingItems) }];

    for (const { label, total } of totals) {
      if (label && totals.length > 1) {
        bodyChildren.push(paragraph([run(label, { bold: true })], { keepNext: true, spacing: { before: 120, after: 60 } }));
      }
      const amountOf = (inst) => total > 0 ? `${formatPrice(Math.round(total * inst.percentage / 100))} + מע"מ` : '';
      if (tpl.numbered) {
        installs.forEach(inst => bodyChildren.push(item(
          `${inst.percentage}% – ${inst.description}${amountOf(inst) ? ` בסך של ${amountOf(inst)}` : ''}`)));
        continue;
      }
      const borders = { top: kit.line, bottom: kit.line, left: kit.line, right: kit.line };
      bodyChildren.push(table([new TableRow({
        cantSplit: true,
        children: installs.map(inst => cell([
          paragraph([run(`${inst.percentage}%`, { bold: true, rtl: false }), run(` ${inst.description}`)], { spacing: { after: 20 } }),
          ...(amountOf(inst) ? [paragraph([run(amountOf(inst), { color: tpl.muted })], flat)] : []),
        ], { borders, width: Math.floor(100 / installs.length), verticalAlign: VerticalAlign.TOP, margins: { top: 100, bottom: 100, left: 140, right: 140 } })),
      })], installs.map(() => Math.floor(10000 / installs.length))), gap(60));
    }

    // Payment clauses for any doc type (filtered by appliesTo in the resolver).
    // Notes are reconciled against clauses by the dedupe-notes doc-skill.
    getClauseTexts('paymentTerms').forEach(text => bodyChildren.push(item(text)));
    if (!selectedClauses?.includes('payment-invoice')) {
      bodyChildren.push(item('לאחר קבלת התשלום המלא תישלח חשבונית מס.'));
    }
  }

  // ── General notes (project-specific remarks; the dedupe-notes skill strips
  // any line that repeats a clause, which can leave them empty) ──
  if (generalNotes) {
    let noteLines = generalNotes.split("\n").filter(l => l.trim());
    // If all notes are on one line, split by period/sentence
    if (noteLines.length === 1 && noteLines[0].includes('. ')) {
      noteLines = noteLines[0].split(/\.\s+/).filter(l => l.trim()).map(l => l.endsWith('.') ? l : l + '.');
    }
    if (noteLines.length > 0) {
      bodyChildren.push(heading("הערות כלליות"), ...noteLines.map(l => item(l)));
    }
  }

  // ── Legal / terms clause sections ──
  // A section is printed when its category has clauses for this document type.
  for (const { key, title } of CLAUSE_SECTIONS) {
    const texts = showsClauseSection(tpl, documentType, key) ? getClauseTexts(key) : [];
    if (texts.length > 0) bodyChildren.push(heading(title), ...texts.map(text => item(text)));
  }

  // ── Signature ── the full block (name, signature, date) for contracts and work
  // orders (doctype-sections skill); a quote gets one approval line for each side.
  const signCell = (label, width) => cell([
    paragraph([run("_________________", { color: tpl.numbered ? tpl.ink : tpl.muted })], { ...centred, spacing: { after: 40 } }),
    paragraph([small(label)], { ...centred, ...flat }),
  ], { width, verticalAlign: VerticalAlign.BOTTOM, margins: { top: 360, bottom: 0, left: 60, right: 60 } });
  const signRow = (labels) => new TableRow({
    cantSplit: true, children: labels.map(label => signCell(label, Math.floor(100 / labels.length))),
  });

  if (tpl.numbered) bodyChildren.push(heading("חתימות"));
  if (data._sectionFlags?.showSignature) {
    if (!selectedClauses?.includes('general-signature-binding')) {
      bodyChildren.push(paragraph([run("חתימה על מסמך זה מהווה אישור והתחייבות לכל הרשום לעיל", { bold: true })],
        { ...centred, keepNext: true, spacing: { before: tpl.numbered ? 60 : 320, after: 60 } }));
    }
    bodyChildren.push(table([
      signRow(["שם הלקוח", "חתימה וחותמת", "תאריך"]),
      signRow(["שם מבצע העבודה", "חתימה וחותמת", "תאריך"]),
    ], [3334, 3333, 3333]));
  } else {
    bodyChildren.push(gap(120), table([signRow(["הלקוח", "הספק"])], [5000, 5000]));
  }

  // ── Footer ──
  const contact = [userProfile.email, userProfile.website, userProfile.phone].filter(Boolean).join(' | ');
  const footerBorders = { ...kit.NO_BORDERS, top: kit.line };
  const footer = new Footer({
    children: [table([new TableRow({
      children: [
        cell([paragraph(logoBuffer ? [new ImageRun({
          data: logoBuffer, transformation: fitLogo(logoBuffer, 60), type: "png",
        })] : [run('')], flat)], { width: 20, borders: footerBorders }),
        cell([
          paragraph([small(supplierLine, { bold: true })], { ...flat, ...toLeft }),
          paragraph([small(contact, { rtl: false })], { ...flat, ...toLeft }),
        ], { width: 80, borders: footerBorders }),
      ],
    })], [2000, 8000])],
  });

  // ── Build Document ──
  const FONT_FACE = { ascii: tpl.font, cs: tpl.font, eastAsia: tpl.font, hAnsi: tpl.font };
  const doc = new Document({
    ...(tpl.page ? { background: { color: tpl.page } } : {}),
    numbering: {
      config: [
        {
          reference: "bullet-list",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.RIGHT,
              style: {
                paragraph: {
                  indent: { left: convertInchesToTwip(0.35), hanging: convertInchesToTwip(0.25) },
                },
                run: { font: FONT_OBJ },
              },
            },
          ],
        },
      ],
    },
    styles: {
      default: {
        document: {
          run: {
            font: FONT_FACE,
            size: `${tpl.body}pt`,
            rightToLeft: true,
            language: { value: "he-IL", bidirectional: "he-IL" },
          },
          paragraph: { bidirectional: true },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: convertInchesToTwip(0.8),
              bottom: convertInchesToTwip(1),
              left: convertInchesToTwip(0.9),
              right: convertInchesToTwip(0.9),
            },
          },
        },
        footers: { default: footer },
        children: bodyChildren,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

// ─── CLI Entry Point ──────────────────────────────────────────────────────────

async function main() {
  const OUTPUT_PATH = IS_PKG
    ? resolveData("output", "sample_quote.docx")
    : path.join(PROJECT_DIR, "output", "sample_quote.docx");

  const defaultData = {
    clientName: "לקוח לדוגמה",
    clientCompany: "חברה לדוגמה בע\"מ",
    documentType: "quote",
    projectDescription: "פרויקט לדוגמה",
    serviceDetails: "שירות לדוגמה — ערוך את הנתונים האלה לפי הצורך.",
    pricingItems: [
      { description: "שירות לדוגמה", quantity: 1, unitPrice: 1000 },
    ],
    paymentTerms: {
      type: "two",
      installments: [
        { percentage: 35, description: "מקדמה בתחילת עבודה" },
        { percentage: 65, description: "יתרת התשלום בסיום" },
      ],
    },
    timeline: "לפי סיכום עם הלקוח.",
    generalNotes: `ההצעה בתוקף ל-30 יום מתאריך הנפקתה.\nהמחיר אינו כולל מע"מ.`,
    date: new Date().toLocaleDateString('he-IL'),
    userProfile: {
      name: '',
      nameEn: '',
      company: '',
      title: '',
      email: '',
      website: '',
      phone: '',
      logoPath: '',
    },
  };

  const buffer = await generateDocument(defaultData);
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, buffer);
  console.log(`Document generated successfully: ${OUTPUT_PATH}`);
}

// Run only when executed directly (not imported as module)
if (!IS_PKG && import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error("Error generating document:", err);
    process.exit(1);
  });
}
