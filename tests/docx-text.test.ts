import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { readDocxText } from '../src/lib/docx-text.ts';

/** A minimal zip with one file, the way Word stores it */
function zip(entries: Array<{ name: string; text: string; stored?: boolean }>): Uint8Array {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const { name, text, stored } of entries) {
    const raw = Buffer.from(text, 'utf8');
    const data = stored ? raw : deflateRawSync(raw);
    const nameBytes = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    parts.push(local, nameBytes, data);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(stored ? 0 : 8, 10);
    dir.writeUInt32LE(data.length, 20);
    dir.writeUInt32LE(raw.length, 24);
    dir.writeUInt16LE(nameBytes.length, 28);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const dirBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dirBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, dirBytes, end]));
}

const DOCUMENT = `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>
<w:p><w:r><w:t>Turkey chili</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">1 lb ground </w:t></w:r><w:r><w:t>turkey &amp; beans</w:t></w:r></w:p>
<w:p></w:p>
<w:p><w:r><w:t>Brown the turkey.</w:t><w:tab/><w:t>10 min</w:t></w:r></w:p>
</w:body></w:document>`;

test('a Word file reads back as its paragraphs, one per line', () => {
  const bytes = zip([
    { name: '[Content_Types].xml', text: '<Types/>', stored: true },
    { name: 'word/document.xml', text: DOCUMENT },
  ]);
  assert.equal(
    readDocxText(bytes),
    'Turkey chili\n1 lb ground turkey & beans\nBrown the turkey.\t10 min'
  );
});

test('a file that is not a Word file reads as nothing', () => {
  assert.equal(readDocxText(new Uint8Array([1, 2, 3])), '');
  assert.equal(readDocxText(zip([{ name: 'other.xml', text: '<x/>' }])), '');
});
