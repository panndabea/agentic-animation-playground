// Minimal client-side PDF writer (no dependency): pages, Helvetica text (WinAnsi), JPEG images, lines/rects.
const enc = new TextEncoder();
const WIN = { '—': 0x97, '–': 0x96, '“': 0x93, '”': 0x94, '‘': 0x91, '’': 0x92, '•': 0x95, '…': 0x85, '€': 0x80, '≈': 0x7e, '→': 0x3e, '·': 0xb7 };
function winAnsi(str) {
  let out = '';
  for (const ch of String(str)) {
    const c = ch.codePointAt(0);
    const b = WIN[ch] ?? (c < 256 ? c : 0x3f);
    const s = String.fromCharCode(b);
    out += s === '(' || s === ')' || s === '\\' ? `\\${s}` : b < 32 ? ' ' : s;
  }
  return out;
}
const latin1 = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };

/** Width and height of a baseline or progressive JPEG. */
export function jpegSize(bytes) {
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const m = bytes[i + 1]; const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (m >= 0xc0 && m <= 0xc3) return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
    i += 2 + len;
  }
  return null;
}

/** Approximate Helvetica advance (fraction of font size) for wrapping. */
const narrow = /[il.,:;'|!\s]/; const wide = /[MWmw@%]/;
export function textWidth(s, size) { let w = 0; for (const ch of String(s)) w += narrow.test(ch) ? 0.28 : wide.test(ch) ? 0.83 : /[A-Z0-9]/.test(ch) ? 0.64 : 0.52; return w * size; }
export function wrap(s, maxW, size) {
  const lines = [];
  for (const para of String(s || '').split(/\n/)) {
    let cur = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? `${cur} ${word}` : word;
      if (textWidth(next, size) > maxW && cur) { lines.push(cur); cur = word; } else cur = next;
    }
    lines.push(cur);
  }
  return lines;
}

export class PdfDoc {
  constructor() { this.pages = []; this.images = []; }
  addPage(w = 842, h = 595) { const p = { w, h, ops: [], imgs: new Set() }; this.pages.push(p); this.page = p; return p; }
  text(x, y, str, { size = 10, bold = false, color = [0, 0, 0] } = {}) {
    this.page.ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color.join(' ')} rg ${x.toFixed(2)} ${(this.page.h - y).toFixed(2)} Td (${winAnsi(str)}) Tj ET`);
  }
  /** Wrapped text block; returns the y below it. */
  para(x, y, str, maxW, opts = {}) { const size = opts.size || 10; const lh = size * 1.25; let yy = y; for (const l of wrap(str, maxW, size)) { if (opts.maxY && yy > opts.maxY) break; this.text(x, yy, l, opts); yy += lh; } return yy; }
  rect(x, y, w, h, { stroke = [0.6, 0.6, 0.6], fill = null, width = 0.5 } = {}) {
    this.page.ops.push(`${width} w ${stroke.join(' ')} RG ${fill ? `${fill.join(' ')} rg ` : ''}${x} ${(this.page.h - y - h).toFixed(2)} ${w} ${h} re ${fill ? 'B' : 'S'}`);
  }
  line(x1, y1, x2, y2, { stroke = [0.6, 0.6, 0.6], width = 0.5 } = {}) { this.page.ops.push(`${width} w ${stroke.join(' ')} RG ${x1} ${this.page.h - y1} m ${x2} ${this.page.h - y2} l S`); }
  /** JPEG bytes drawn into the box (x, y top-left, w × h); keeps the aspect ratio, centred. */
  image(jpeg, x, y, w, h) {
    const sz = jpegSize(jpeg); if (!sz) throw new Error('Not a JPEG image');
    const id = this.images.push({ data: jpeg, ...sz }) - 1;
    const s = Math.min(w / sz.width, h / sz.height); const dw = sz.width * s; const dh = sz.height * s;
    const dx = x + (w - dw) / 2; const dy = this.page.h - (y + (h - dh) / 2) - dh;
    this.page.imgs.add(id);
    this.page.ops.push(`q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${dx.toFixed(2)} ${dy.toFixed(2)} cm /Im${id} Do Q`);
    return { w: dw, h: dh };
  }
  /** → Uint8Array */
  save({ title = '' } = {}) {
    const objs = []; const add = (parts) => objs.push(parts); // parts: array of string|Uint8Array
    add(['<< /Type /Catalog /Pages 2 0 R >>']);
    add(null); // pages, filled below
    add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']);
    add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']);
    add([`<< /Title (${winAnsi(title)}) /Producer (Agentic Previs) >>`]);
    const imgObj = this.images.map((im) => add([`<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n`, im.data, '\nendstream']));
    const kids = [];
    for (const p of this.pages) {
      const content = latin1(p.ops.join('\n'));
      const c = add([`<< /Length ${content.length} >>\nstream\n`, content, '\nendstream']);
      const xo = [...p.imgs].map((i) => `/Im${i} ${imgObj[i]} 0 R`).join(' ');
      kids.push(add([`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.w} ${p.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${xo} >> >> /Contents ${c} 0 R >>`]));
    }
    objs[1] = [`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`];
    const chunks = []; let len = 0; const offsets = [];
    const put = (x) => { const u = typeof x === 'string' ? latin1(x) : x; chunks.push(u); len += u.length; };
    put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    objs.forEach((parts, i) => { offsets.push(len); put(`${i + 1} 0 obj\n`); for (const x of parts) put(x); put('\nendobj\n'); });
    const xref = len;
    put(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
    put(`trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(len); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }
}
export const utf8 = (s) => enc.encode(s);
