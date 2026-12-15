// Static mockups for TASK-026..031 (document templates + picker). Fake data only. No app code.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const fonts = path.resolve(here, '../../assets/fonts');

const D = {
  title: 'הצעת מחיר', no: 'מס׳ 2026-041', date: '15.12.2026', valid: 'בתוקף 30 יום',
  from: { name: 'דנה לוי', role: 'עיצוב ומיתוג', mail: 'dana@example.com', phone: '050-0000000' },
  to: { name: 'סטודיו גל ים בע״מ', person: 'לכבוד: יואב כהן', mail: 'office@example.co.il' },
  project: 'מיתוג מחדש לסטודיו גל ים',
  desc: 'זהות חזותית חדשה לסטודיו: לוגו, ספר מותג קצר ותבניות לרשתות חברתיות, מוכנות לשימוש מיידי.',
  scope: ['שלוש כיווני לוגו ראשוניים ובחירת כיוון אחד לפיתוח', 'ספר מותג: צבעים, טיפוגרפיה ושימושי לוגו', 'שש תבניות לפוסטים ולסטוריז', 'שני סבבי תיקונים לכל תוצר'],
  items: [['עיצוב לוגו', 1, 4500], ['ספר מותג', 1, 3200], ['תבניות לרשתות חברתיות', 6, 300]],
  timeline: [['שבוע 1', 'כיווני לוגו'], ['שבועות 2–3', 'פיתוח הכיוון שנבחר וספר מותג'], ['שבוע 4', 'תבניות ומסירה']],
  payment: [['מקדמה עם החתימה', 35], ['במסירה', 65]],
  notes: ['המחירים אינם כוללים מע״מ.', 'עבודה נוספת מעבר להיקף: 200 ₪ לשעה בתוספת מע״מ.', 'קובצי המקור נמסרים עם התשלום האחרון.'],
  legal: ['זכויות היוצרים בתוצרים הסופיים עוברות ללקוח עם התשלום המלא.', 'הספק רשאי להציג את העבודה בתיק העבודות שלו.', 'ביטול לאחר תחילת העבודה: התשלום יהיה לפי החלק שבוצע.', 'כל שינוי בהיקף יתואם מראש ובכתב.'],
};
const sum = D.items.reduce((s, [, q, p]) => s + q * p, 0);
const ils = n => n.toLocaleString('he-IL') + ' ₪';

const SKINS = {
  clear: { he: 'בהיר', en: 'Clear', accent: '#2563EB', sections: ['fromto', 'desc', 'pricing', 'payment', 'notes', 'sign'],
    vars: `--accent:#2563EB; --page:#fff; --ink:#1f2937; --muted:#6b7280; --gap:10px;`,
    rules: `.sec h2{font-size:13px;color:var(--accent);font-weight:700;margin:0 0 6px}
      table{border-collapse:collapse} td,th{border:0;padding:6px 8px} tbody tr:nth-child(odd){background:#f3f6fd}
      th{color:var(--muted);font-weight:500;font-size:12px;text-align:right;border-bottom:1px solid #e5e7eb}
      .fromto{display:flex;gap:24px} .fromto>div{flex:1} .hdr{border-bottom:2px solid var(--accent);padding-bottom:10px}` },
  professional: { he: 'מקצועי', en: 'Professional', accent: '#1E3A5F', sections: ['fromto', 'desc', 'scope', 'pricing', 'timeline', 'payment', 'notes', 'legal', 'sign'],
    vars: `--accent:#1E3A5F; --page:#fff; --ink:#1a1d23; --muted:#5b6575; --gap:16px;`,
    rules: `.sec h2{font-size:14px;background:#D6E4F0;color:var(--accent);padding:6px 10px;margin:0 0 8px;font-weight:700}
      table{border-collapse:collapse} td,th{border:1px solid #c9d3de;padding:6px 8px} th{background:#D6E4F0;color:var(--accent);text-align:right}
      .fromto{display:grid;grid-template-columns:1fr 1fr;border:1px solid #c9d3de} .fromto>div{background:#eef4fa;padding:10px;text-align:center}
      .fromto>div+div{border-inline-start:1px solid #c9d3de} .hdr{border-bottom:3px solid var(--accent);padding-bottom:12px}` },
  creative: { he: 'יצירתי', en: 'Creative', accent: '#C0614B', sections: ['fromto', 'desc', 'scope', 'pricing', 'timeline', 'payment', 'sign'],
    vars: `--accent:#C0614B; --page:#FAFAF8; --ink:#2b2622; --muted:#8a7f76; --gap:22px;`,
    rules: `body .page{font-weight:300}
      .sec h2{font-size:18px;color:var(--accent);font-weight:400;margin:0 0 8px;letter-spacing:.2px}
      .sec h2::before{content:'';display:inline-block;width:18px;height:2px;background:var(--accent);vertical-align:middle;margin-inline-end:8px}
      table{border-collapse:collapse} td,th{border:0;padding:8px 10px} td:first-child{padding-inline-start:0} td:last-child{padding-inline-end:0} th{display:none} td.n{color:var(--muted)}
      tfoot td{border-top:1px solid #e4ddd6;font-weight:500} .fromto{display:flex;gap:32px;font-size:13px} .fromto b{font-weight:500}
      .hdr h1{font-size:34px;font-weight:300} .hdr{padding-bottom:6px}` },
  legal: { he: 'משפטי', en: 'Legal', accent: '#111', sections: ['fromto', 'desc', 'scope', 'pricing', 'timeline', 'payment', 'notes', 'legal', 'sign'], numbered: true,
    vars: `--accent:#111; --page:#fff; --ink:#111; --muted:#444; --gap:8px;`,
    rules: `body .page{font-size:13px;line-height:1.5}
      .sec h2{font-size:13.5px;font-weight:700;margin:0 0 4px;text-decoration:underline}
      table{border-collapse:collapse} td,th{border:1px solid #888;padding:4px 6px} th{text-align:right;font-weight:700}
      .fromto{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px} .hdr{flex-direction:column;align-items:center;text-align:center;border-bottom:1px solid #111;padding-bottom:8px}
      .hdr .meta{justify-content:center} .sign .line{border-top:1px solid #111}` },
  standard: { he: 'סטנדרטי', en: 'Standard', accent: '#0F6674', sections: ['fromto', 'desc', 'scope', 'pricing', 'timeline', 'payment', 'notes', 'sign'],
    vars: `--accent:#0F6674; --page:#fff; --ink:#1a1d23; --muted:#6b7280; --gap:16px;`,
    rules: `.sec h2{font-size:14px;font-weight:700;color:var(--accent);border-inline-start:3px solid var(--accent);padding-inline-start:8px;margin:0 0 8px}
      table{border-collapse:collapse} td,th{border-bottom:1px solid #e5e7eb;padding:7px 8px} th{background:#f1f7f8;color:var(--accent);text-align:right;font-weight:600}
      .fromto{display:grid;grid-template-columns:1fr 1fr;gap:16px;background:#f1f7f8;padding:12px;border-radius:8px} .hdr{border-bottom:1px solid #e5e7eb;padding-bottom:12px}` },
};

function doc(key) {
  const s = SKINS[key]; let n = 0;
  const H = t => `<h2>${s.numbered ? (++n) + '. ' : ''}${t}</h2>`;
  const li = (arr, k) => s.numbered ? arr.map((x, i) => `<p class="cl">${n}.${i + 1} ${x}</p>`).join('') : `<ul>${arr.map(x => `<li>${x}</li>`).join('')}</ul>`;
  const parts = {
    fromto: () => `<section class="sec">${s.numbered ? H('הצדדים') : ''}<div class="fromto"><div><small>מאת</small><br><b>${D.from.name}</b><br>${D.from.role}<br><span dir="ltr">${D.from.mail}</span></div><div><small>אל</small><br><b>${D.to.name}</b><br>${D.to.person}<br><span dir="ltr">${D.to.mail}</span></div></div></section>`,
    desc: () => `<section class="sec">${H('תיאור הפרויקט')}<p><b>${D.project}</b>. ${D.desc}</p></section>`,
    scope: () => `<section class="sec">${H('היקף העבודה')}${li(D.scope)}</section>`,
    pricing: () => `<section class="sec">${H('תמחור')}<table><thead><tr><th>פריט</th><th>כמות</th><th>מחיר</th><th>סה״כ</th></tr></thead><tbody>${D.items.map(([t, q, p]) => `<tr><td>${t}</td><td class="n">${q}</td><td class="n">${ils(p)}</td><td>${ils(q * p)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">סה״כ לפני מע״מ</td><td><b>${ils(sum)}</b></td></tr></tfoot></table></section>`,
    timeline: () => `<section class="sec">${H('לוח זמנים')}${s.numbered ? D.timeline.map(([w, t], i) => `<p class="cl">${n}.${i + 1} ${w}: ${t}</p>`).join('') : `<ul>${D.timeline.map(([w, t]) => `<li><b>${w}:</b> ${t}</li>`).join('')}</ul>`}</section>`,
    payment: () => `<section class="sec">${H('תנאי תשלום')}${s.numbered ? D.payment.map(([t, p], i) => `<p class="cl">${n}.${i + 1} ${p}% (${ils(sum * p / 100)}) ${t}</p>`).join('') : `<div class="pay">${D.payment.map(([t, p]) => `<div><b>${p}%</b> ${t}<br><span>${ils(sum * p / 100)}</span></div>`).join('')}</div>`}</section>`,
    notes: () => `<section class="sec">${H('הערות')}${li(D.notes)}</section>`,
    legal: () => `<section class="sec">${H('תנאים משפטיים')}${li(D.legal)}</section>`,
    sign: () => `<section class="sec sign">${s.numbered ? H('חתימות') : ''}<div class="signs"><div><div class="line"></div>הלקוח</div><div><div class="line"></div>הספק</div></div></section>`,
  };
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Heebo:wght@300;400;500;600;700&display=swap" rel="stylesheet"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
@font-face{font-family:HeeboLocal;src:url('../../assets/fonts/Heebo-Regular.ttf');font-weight:300 500}
@font-face{font-family:HeeboLocal;src:url('../../assets/fonts/Heebo-Bold.ttf');font-weight:600 800}
html{background:#e9ebee} body{margin:0;padding:32px 16px;font-family:Heebo,HeeboLocal,Arial,sans-serif}
.page{${s.vars}background:var(--page);color:var(--ink);max-width:794px;margin:0 auto;padding:48px 56px;box-shadow:0 2px 14px rgba(0,0,0,.08);font-size:14px;line-height:1.65;box-sizing:border-box}
.page .sec{margin-top:var(--gap)} .page p{margin:0} .page ul{margin:0;padding-inline-start:18px} .page small{color:var(--muted)}
.hdr{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap} .hdr h1{margin:0;font-size:26px;color:var(--accent);line-height:1.2}
.meta{display:flex;gap:14px;color:var(--muted);font-size:12px;flex-wrap:wrap}
table{width:100%} td.n{white-space:nowrap} tfoot td{font-weight:600}
.pay{display:flex;gap:12px} .pay>div{flex:1;border:1px solid #e5e7eb;border-radius:8px;padding:8px 10px} .pay span{color:var(--muted)}
.signs{display:flex;gap:48px;margin-top:28px;text-align:center;color:var(--muted)} .signs>div{flex:1} .line{border-top:1px solid #9ca3af;margin-bottom:6px}
.foot{margin-top:28px;padding-top:8px;border-top:1px solid #e5e7eb;display:flex;justify-content:space-between;color:var(--muted);font-size:11px}
.cl{margin:2px 0 !important}
${s.rules}
@media (max-width:600px){body{padding:12px 8px}.page{padding:24px 18px;font-size:13.5px}.fromto,.signs{grid-template-columns:1fr !important;flex-direction:column;gap:10px !important}.pay{flex-direction:column}.hdr h1{font-size:22px}}
</style></head><body><div class="page">
<header class="hdr"><div><h1>${D.title}</h1><div class="meta"><span>${D.no}</span><span>${D.date}</span><span>${D.valid}</span></div></div><div style="color:var(--muted);font-size:12px">${D.from.name} · ${D.from.role}</div></header>
${s.sections.map(k => parts[k]()).join('\n')}
<div class="foot"><span>${D.from.name} · <span dir="ltr">${D.from.phone}</span></span><span>תבנית: ${s.he}</span></div>
</div></body></html>`;
}
for (const k of Object.keys(SKINS)) writeFileSync(path.join(here, `template-${k}.html`), doc(k));
export { SKINS };

// Picker: Settings modal, new "טופס" tab, using the app's own tokens and settings-modal styles.
const ic = {
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
};
const desc = { clear: 'עמוד אחד, בלי סעיפים משפטיים. להצעות מהירות.', professional: 'כל הסעיפים, טבלאות מלאות ובלוק מאת/אל.', creative: 'רגוע ואוורירי, לתיאור עבודה כסיפור.', legal: 'בלי צבע, סעיפים ממוספרים וחתימה רשמית.', standard: 'מאוזן, שבעה סעיפים ותשלום 35/65.' };
const order = ['standard', 'clear', 'professional', 'creative', 'legal'];
const thumb = k => { const a = SKINS[k].accent; const bg = k === 'creative' ? '#FAFAF8' : '#fff';
  return `<div class="th" style="background:${bg}"><i style="background:${a};width:46%;height:5px"></i><i style="width:70%"></i><i style="width:58%"></i><i style="background:${k === 'professional' ? '#D6E4F0' : 'transparent'};border-inline-start:${k === 'standard' ? '2px solid ' + a : '0'};width:40%;height:4px;margin-top:5px"></i><i style="width:80%"></i><i style="width:64%"></i></div>`; };
const picker = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Heebo:wght@300;400;500;600;700&display=swap" rel="stylesheet"><style>
:root{--card-bg:#fff;--border:#e5e7eb;--text-primary:#1a1d23;--text-secondary:#6b7280;--text-muted:#9ca3af;--accent:#2ba8a0;--accent-text:#1e918a;--accent-subtle:rgba(43,168,160,.07);--accent-border:rgba(43,168,160,.3);--elevated-bg:#f3f4f6}
body{margin:0;min-height:100vh;font-family:Heebo,sans-serif;background:#f4f5f7;display:flex;align-items:center;justify-content:center}
.overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px}
.settings-modal{background:var(--card-bg);border:1px solid var(--border);border-radius:16px;width:100%;max-width:520px;box-shadow:0 24px 60px rgba(0,0,0,.35);overflow:hidden}
.settings-header{display:flex;align-items:center;padding:20px 20px 0}.settings-header h2{margin:0;font-size:1.1rem;font-weight:700;color:var(--text-primary)}
.settings-close{margin-inline-start:auto;background:none;border:0;font-size:22px;color:var(--text-muted)}
.settings-tabs{display:flex;padding:0 20px;border-bottom:1px solid var(--border);margin-top:16px}
.settings-tab-btn{font:600 .82rem Heebo,sans-serif;color:var(--text-muted);background:none;border:0;padding:10px 16px 12px;position:relative}
.settings-tab-btn.active{color:var(--accent-text)}.settings-tab-btn.active::after{content:'';position:absolute;bottom:-1px;right:0;left:0;height:2px;background:var(--accent)}
.settings-body{padding:20px}.lbl{font-size:.8rem;font-weight:600;color:#374151;margin:0 0 4px}.hint{font-size:.78rem;color:var(--text-secondary);margin:0 0 14px}
.opt{display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px}
.opt.on{border-color:var(--accent-border);background:var(--accent-subtle)}
.th{width:54px;height:68px;border:1px solid var(--border);border-radius:4px;padding:7px 6px;box-sizing:border-box;flex-shrink:0;display:flex;flex-direction:column;gap:4px}
.th i{display:block;height:3px;background:#d9dde3;border-radius:1px}
.txt{flex:1}.txt b{font-size:.88rem;color:var(--text-primary);font-weight:600}.txt p{margin:2px 0 0;font-size:.76rem;color:var(--text-secondary)}
.tag{font-size:.68rem;color:var(--accent-text);background:var(--accent-subtle);border:1px solid var(--accent-border);border-radius:8px;padding:1px 7px;margin-inline-start:6px;font-weight:500}
.radio{width:18px;height:18px;border-radius:50%;border:1.5px solid #cbd1d8;display:flex;align-items:center;justify-content:center;color:#fff}
.opt.on .radio{background:var(--accent);border-color:var(--accent)}.radio svg{width:12px;height:12px}
.foot{display:flex;gap:8px;justify-content:flex-start;margin-top:14px}
.btn{display:inline-flex;align-items:center;gap:6px;font:600 .8rem Heebo,sans-serif;border-radius:8px;padding:8px 14px;border:1px solid var(--border);background:#fff;color:var(--text-primary)}
.btn svg{width:15px;height:15px}.btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}
</style></head><body><div class="overlay"><div class="settings-modal">
<div class="settings-header"><h2>הגדרות</h2><button class="settings-close">&times;</button></div>
<div class="settings-tabs"><button class="settings-tab-btn">פרופיל</button><button class="settings-tab-btn active">טופס</button><button class="settings-tab-btn">AI</button><button class="settings-tab-btn">אודות</button></div>
<div class="settings-body"><p class="lbl">תבנית מסמך</p><p class="hint">איך ייראו הצעות המחיר והחוזים שתייצרו. אפשר להחליף בכל מסמך.</p>
${order.map(k => `<div class="opt${k === 'standard' ? ' on' : ''}">${thumb(k)}<div class="txt"><b>${SKINS[k].he}</b>${k === 'standard' ? '<span class="tag">ברירת מחדל</span>' : ''}<p>${desc[k]}</p></div><span class="radio">${k === 'standard' ? ic.check : ''}</span></div>`).join('')}
<div class="foot"><button class="btn primary">${ic.check}שמירה</button><button class="btn">${ic.eye}תצוגה מקדימה</button></div>
</div></div></div></body></html>`;
writeFileSync(path.join(here, 'picker.html'), picker);
