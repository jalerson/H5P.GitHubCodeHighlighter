import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { createZip } from '../scripts/zip.mjs';

test('createZip writes entries readable by a ZIP reader', () => {
  const entries = [
    { name: 'h5p.json', data: Buffer.from('{"title":"ção"}') },
    { name: 'dir/file.js', data: Buffer.from('console.log(1);\n'.repeat(50)) }
  ];
  const zip = createZip(entries);

  // End of central directory
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt16LE(end + 10), entries.length);

  // Walk the local headers
  let offset = 0;
  for (const entry of entries) {
    assert.equal(zip.readUInt32LE(offset), 0x04034b50);
    const compressedSize = zip.readUInt32LE(offset + 18);
    const nameLength = zip.readUInt16LE(offset + 26);
    const name = zip.subarray(offset + 30, offset + 30 + nameLength).toString('utf8');
    const start = offset + 30 + nameLength;
    assert.equal(name, entry.name);
    assert.deepEqual(inflateRawSync(zip.subarray(start, start + compressedSize)), entry.data);
    offset = start + compressedSize;
  }
});
