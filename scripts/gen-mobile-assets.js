/* Generates solid-color placeholder PNG assets for all 4 mobile apps.
 * Run: node scripts/gen-mobile-assets.js
 * Replace these with branded assets before App Store / Play Store submission.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c, table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makePng(width, height, [r, g, b]) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 2;   // color type RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3).fill(0).map ? Buffer.alloc(width * 3) : Buffer.alloc(width * 3)]);
  // build row: filter byte 0, then RGB pixels
  const pixelRow = Buffer.alloc(1 + width * 3);
  pixelRow[0] = 0;
  for (let x = 0; x < width; x++) {
    pixelRow[1 + x * 3] = r;
    pixelRow[2 + x * 3] = g;
    pixelRow[3 + x * 3] = b;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => pixelRow));
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const RED = [220, 38, 38];      // #DC2626
const DARK = [15, 15, 15];       // #0F0F0F
const WHITE = [255, 255, 255];

const APPS = ['customer', 'driver', 'agent', 'vendor'];
const FILES = [
  { name: 'icon.png',              w: 1024, h: 1024, color: RED },
  { name: 'adaptive-icon.png',     w: 1024, h: 1024, color: RED },
  { name: 'splash.png',            w: 1242, h: 2436, color: DARK },
  { name: 'notification-icon.png', w: 96,   h: 96,   color: WHITE },
  { name: 'favicon.png',           w: 48,   h: 48,   color: RED },
];

for (const app of APPS) {
  const dir = path.join(__dirname, '..', 'mobile', app, 'assets');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of FILES) {
    const out = path.join(dir, f.name);
    fs.writeFileSync(out, makePng(f.w, f.h, f.color));
    console.log('wrote', out);
  }
}
console.log('Done.');
