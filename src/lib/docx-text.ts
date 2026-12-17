import { inflateRawSync } from 'node:zlib';

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_HEADER = 0x04034b50;
const DOCUMENT = 'word/document.xml';

/** One file's bytes from a zip, or null if it isn't there. */
function readZipEntry(bytes: Buffer, wanted: string): Buffer | null {
  // The directory's end record sits in the last 64 KB, after any comment
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (bytes.readUInt32LE(i) === END_OF_DIRECTORY) {
      end = i;
      break;
    }
  }
  if (end < 0) return null;

  const count = bytes.readUInt16LE(end + 10);
  let at = bytes.readUInt32LE(end + 16);
  for (let n = 0; n < count && at + 46 <= bytes.length; n++) {
    if (bytes.readUInt32LE(at) !== DIRECTORY_ENTRY) return null;
    const method = bytes.readUInt16LE(at + 10);
    const size = bytes.readUInt32LE(at + 20);
    const nameLength = bytes.readUInt16LE(at + 28);
    const extraLength = bytes.readUInt16LE(at + 30);
    const commentLength = bytes.readUInt16LE(at + 32);
    const local = bytes.readUInt32LE(at + 42);
    const name = bytes.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extraLength + commentLength;
    if (name !== wanted) continue;

    if (local + 30 > bytes.length || bytes.readUInt32LE(local) !== LOCAL_HEADER) {
      return null;
    }
    const start =
      local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const data = bytes.subarray(start, start + size);
    if (method === 0) return data;
    if (method === 8) return inflateRawSync(data);
    return null;
  }
  return null;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return ENTITIES[code] ?? whole;
    const value =
      code[1].toLowerCase() === 'x'
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
    return Number.isFinite(value) ? String.fromCodePoint(value) : whole;
  });

/**
 * The text of a Word (.docx) file, one paragraph per line. Formatting is left
 * out. Anything that isn't a Word file reads as ''.
 */
export function readDocxText(bytes: Uint8Array): string {
  let xml: string;
  try {
    const document = readZipEntry(Buffer.from(bytes), DOCUMENT);
    if (!document) return '';
    xml = document.toString('utf8');
  } catch {
    return '';
  }

  const lines: string[] = [];
  for (const paragraph of xml.split(/<\/w:p>/)) {
    let line = '';
    // Text runs, tabs and line breaks, in order
    for (const [, text, tag] of paragraph.matchAll(
      /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g
    )) {
      if (tag === 'tab') line += '\t';
      else if (tag) line += '\n';
      else line += decode(text);
    }
    if (line.trim()) lines.push(line.trimEnd());
  }
  return lines.join('\n');
}
