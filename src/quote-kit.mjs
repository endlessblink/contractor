/**
 * Word building blocks for quotes, contracts and work orders, drawn in one document template
 * (see shared/doc-templates.mjs). CVs have their own layout and do not use this.
 */
import {
  AlignmentType, BorderStyle, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow,
  TextRun, VerticalAlign, WidthType,
} from 'docx';
import { stripBullet } from './shared/doc-skills/service-options.mjs';

const NONE = { style: BorderStyle.NONE, size: 0, color: 'auto' };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE };
const NO_TABLE_BORDERS = { ...NO_BORDERS, insideHorizontal: NONE, insideVertical: NONE };
const HEBREW = { value: 'he-IL', bidirectional: 'he-IL' };

export function createQuoteKit(tpl) {
  const FONT = { ascii: tpl.font, cs: tpl.font, eastAsia: tpl.font, hAnsi: tpl.font };
  const line = { style: BorderStyle.SINGLE, size: 4, color: tpl.line };
  const strong = { style: BorderStyle.SINGLE, size: 12, color: tpl.accent };
  const fill = color => ({ type: ShadingType.CLEAR, color: 'auto', fill: color });
  let section = 0;
  let clause = 0;

  /** `pt` sets the size for both Latin and Hebrew text; `bold` does the same for weight. */
  function run(text, { pt = tpl.body, bold = false, rtl = true, ...rest } = {}) {
    return new TextRun({
      text: String(text ?? ''),
      rightToLeft: rtl,
      font: FONT,
      size: `${pt}pt`,
      sizeComplexScript: `${pt}pt`,
      bold,
      boldComplexScript: bold,
      color: tpl.ink,
      language: rtl ? HEBREW : { value: 'en-US' },
      ...rest,
    });
  }

  function paragraph(children, opts = {}) {
    return new Paragraph({
      bidirectional: true,
      children: Array.isArray(children) ? children : [children],
      spacing: { after: 80 },
      ...opts,
    });
  }

  const gap = (after = 40) => paragraph([run('', { pt: 4 })], { spacing: { before: 0, after } });

  function heading(text) {
    section += 1;
    clause = 0;
    const base = { keepNext: true, spacing: { before: tpl.before, after: tpl.after } };
    const label = (value, opts = {}) => run(value, { pt: tpl.heading, bold: true, color: tpl.accent, ...opts });
    switch (tpl.headingStyle) {
      case 'band':
        return paragraph([label(text)], { ...base, shading: fill(tpl.band) });
      case 'bar':
        // A shaded space is the side bar: it always sits where the line starts, while paragraph side
        // borders in right-to-left text land on different sides in different word processors.
        return paragraph([label(' ', { shading: fill(tpl.accent) }), label(`  ${text}`)], base);
      case 'dash':
        return paragraph([label('—  ', { bold: false }), label(text, { bold: false })], base);
      case 'numbered':
        return paragraph([label(`${section}. ${text}`, { underline: {} })], base);
      default:
        return paragraph([label(text)], base);
    }
  }

  /** One line of a list: a bullet, or 3.1, 3.2 … in a numbered template. */
  function item(content, opts = {}) {
    const runs = Array.isArray(content) ? content : [run(stripBullet(content))];
    if (tpl.numbered) {
      clause += 1;
      return paragraph([run(`${section}.${clause} `), ...runs], { spacing: { after: 40 }, ...opts });
    }
    return paragraph(runs, { spacing: { after: 50 }, numbering: { reference: 'bullet-list', level: 0 }, ...opts });
  }

  function cell(content, { width, columnSpan, borders = NO_BORDERS, shade, alignment, margins, bold, color, verticalAlign } = {}) {
    const children = Array.isArray(content)
      ? content
      : [paragraph([run(content, { bold, ...(color ? { color } : {}) })], { spacing: { after: 0 }, ...(alignment ? { alignment } : {}) })];
    return new TableCell({
      children,
      borders,
      verticalAlign: verticalAlign || VerticalAlign.CENTER,
      margins: margins || { top: 70, bottom: 70, left: 100, right: 100 },
      ...(shade ? { shading: fill(shade) } : {}),
      ...(width ? { width: { size: width, type: WidthType.PERCENTAGE } } : {}),
      ...(columnSpan ? { columnSpan } : {}),
    });
  }

  function table(rows, columnWidths) {
    return new Table({
      visuallyRightToLeft: true,
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      columnWidths,
      borders: NO_TABLE_BORDERS,
      rows,
    });
  }

  /** How one row of a data table is drawn. kind: 'head' | 'body' | 'foot'. */
  function rowStyle(kind, index = 0) {
    const head = kind === 'head';
    const foot = kind === 'foot';
    switch (tpl.tableStyle) {
      case 'grid':
        return { borders: { top: line, bottom: line, left: line, right: line }, shade: head ? tpl.band : undefined };
      case 'striped':
        return {
          borders: head ? { ...NO_BORDERS, bottom: line } : NO_BORDERS,
          shade: kind === 'body' && index % 2 === 0 ? tpl.soft : undefined,
        };
      case 'open':
        return { borders: foot ? { ...NO_BORDERS, top: line } : NO_BORDERS };
      default:
        return { borders: { ...NO_BORDERS, bottom: line }, shade: head ? tpl.soft : undefined };
    }
  }

  const headColor = tpl.tableStyle === 'striped' || tpl.tableStyle === 'open' ? tpl.muted : tpl.accent;

  function headRow(labels, widths) {
    const style = rowStyle('head');
    return new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: labels.map((label, i) => cell(label, { ...style, width: widths[i], bold: true, color: headColor })),
    });
  }

  return {
    NO_BORDERS, NO_TABLE_BORDERS, line, strong, fill,
    run, paragraph, gap, heading, item, cell, table, rowStyle, headRow,
  };
}

