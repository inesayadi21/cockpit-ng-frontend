import { FieldType } from '../models/query';
import { Cell, Table } from './query-engine';

/**
 * Création d'un fichier Excel (.xlsx), sans bibliothèque.
 *
 * Un .xlsx est une archive ZIP qui contient quelques fichiers XML :
 * la feuille (les cellules), les styles (formats de nombre) et des fichiers qui les relient.
 */

// Numéros de style, dans l'ordre de <cellXfs> plus bas
const STYLE = { normal: 0, header: 1, number: 2, amount: 3, percent: 4, date: 5 };

const STYLES_XML = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3">
<numFmt numFmtId="165" formatCode="#,##0.00&quot; TND&quot;"/>
<numFmt numFmtId="166" formatCode="0.0#&quot; %&quot;"/>
<numFmt numFmtId="167" formatCode="dd/mm/yyyy"/>
</numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEFF4FF"/></patternFill></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="6">
<xf xfId="0"/>
<xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/>
<xf xfId="0" numFmtId="3" applyNumberFormat="1"/>
<xf xfId="0" numFmtId="165" applyNumberFormat="1"/>
<xf xfId="0" numFmtId="166" applyNumberFormat="1"/>
<xf xfId="0" numFmtId="167" applyNumberFormat="1"/>
</cellXfs>
</styleSheet>`;

const escapeXml = (text: string) =>
  text
    // Caractères de contrôle interdits en XML : Excel refuserait d'ouvrir le fichier
    // (les rechercher est justement le but : la règle « pas de caractère de contrôle » ne s'applique pas ici)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 0 → A, 25 → Z, 26 → AA */
/**
 * Cellule de fichier CSV, entre guillemets. Une cellule commençant par = + - @, une tabulation ou un retour
 * chariot serait lue comme une formule par Excel (injection de formule, liste OWASP) : on la préfixe d'une apostrophe.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function columnName(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  return index < 26 ? letter : columnName(Math.floor(index / 26) - 1) + letter;
}

/** Excel compte les dates en jours depuis le 30/12/1899. */
function excelDate(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const time = Date.parse(value.slice(0, 10));
  return Number.isNaN(time) ? null : time / 86_400_000 + 25_569;
}

function cellXml(ref: string, value: Cell, type: FieldType): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    const style =
      type === 'amount' ? STYLE.amount
      : type === 'percent' ? STYLE.percent
      : Number.isInteger(value) ? STYLE.number
      : STYLE.normal;
    return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  }
  const date = type === 'date' ? excelDate(value) : null;
  if (date !== null) return `<c r="${ref}" s="${STYLE.date}"><v>${date}</v></c>`;
  // Texte explicite : une valeur comme « =1+1 » reste du texte, jamais une formule
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function sheetXml({ cols, rows }: Table): string {
  const widths = cols.map((c) => {
    const longest = rows.slice(0, 200).reduce((n, r) => Math.max(n, String(r[c.id] ?? '').length), c.label.length);
    return Math.min(50, longest + (c.type === 'amount' ? 8 : 4));
  });
  const header = cols
    .map((c, i) => `<c r="${columnName(i)}1" s="${STYLE.header}" t="inlineStr"><is><t>${escapeXml(c.label)}</t></is></c>`)
    .join('');
  const names = cols.map((_, i) => columnName(i));
  const body = rows.map((row, r) => {
    const cells = cols.map((c, i) => cellXml(names[i] + (r + 2), row[c.id], c.type)).join('');
    return `<row r="${r + 2}">${cells}</row>`;
  });
  const range = `A1:${names.at(-1)}${rows.length + 1}`;
  return (
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData><row r="1">${header}</row>${body.join('')}</sheetData>` +
    `<autoFilter ref="${range}"/></worksheet>`
  );
}

/** Nom d'onglet accepté par Excel : 31 caractères maximum, sans \ / ? * [ ] : */
const sheetName = (title: string) =>
  title.replace(/[\\/?*[\]:]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || 'Données';

export function buildXlsx(title: string, table: Table): Uint8Array<ArrayBuffer> {
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageNs = 'http://schemas.openxmlformats.org/package/2006';
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files: Record<string, string> = {
    '[Content_Types].xml':
      `<Types xmlns="${packageNs}/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/></Types>`,
    '_rels/.rels':
      `<Relationships xmlns="${packageNs}/relationships">` +
      `<Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${office}">` +
      `<sheets><sheet name="${escapeXml(sheetName(title))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':
      `<Relationships xmlns="${packageNs}/relationships">` +
      `<Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES_XML,
    'xl/worksheets/sheet1.xml': sheetXml(table),
  };
  const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  return zip(Object.entries(files).map(([name, xml]) => ({ name, text: declaration + xml })));
}

// ---------- Archive ZIP (sans compression) ----------

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

/** Somme de contrôle exigée par le format ZIP. */
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files: { name: string; text: string }[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;

  /** Écrit une suite de nombres : [valeur, taille en octets] */
  const header = (...fields: [number, 2 | 4][]) => {
    const view = new DataView(new ArrayBuffer(fields.reduce((n, [, size]) => n + size, 0)));
    let at = 0;
    for (const [value, size] of fields) {
      if (size === 2) view.setUint16(at, value, true);
      else view.setUint32(at, value, true);
      at += size;
    }
    return new Uint8Array(view.buffer);
  };

  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.text);
    // version, options, méthode (0 = sans compression), heure, date (01/01/1980), contrôle, tailles
    const common: [number, 2 | 4][] = [
      [20, 2], [0, 2], [0, 2], [0, 2], [0x21, 2],
      [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2],
    ];
    const local = header([0x04034b50, 4], ...common);
    index.push(header([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), name);
    parts.push(local, name, data);
    offset += local.length + name.length + data.length;
  }

  const indexSize = index.reduce((n, p) => n + p.length, 0);
  const end = header(
    [0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [indexSize, 4], [offset, 4], [0, 2],
  );
  const all = [...parts, ...index, end];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of all) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
