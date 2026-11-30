// Generates the PWA icons (simple mountain mark) as PNGs with no image dependencies.
// Run: node scripts/make-icons.mjs
import fs from "node:fs";
import zlib from "node:zlib";

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (buf) => {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function render(size, { maskable }) {
  const px = Buffer.alloc(size * size * 4);
  const pad = maskable ? 0.2 : 0.08; // maskable icons need a safe zone
  const s = (v) => v * size;
  const inTri = (x, y, ax, ay, bx, by, cx, cy) => {
    const d = (x1, y1, x2, y2, x3, y3) => (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
    const d1 = d(x, y, ax, ay, bx, by), d2 = d(x, y, bx, by, cx, cy), d3 = d(x, y, cx, cy, ax, ay);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  const inner = 1 - 2 * pad;
  const P = (u, v) => [s(pad + u * inner), s(pad + v * inner)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rgb = [23, 23, 23]; // near-black background
      const [sx, sy] = P(0.72, 0.22);
      if ((x - sx) ** 2 + (y - sy) ** 2 < (s(0.09 * inner)) ** 2) rgb = [16, 185, 129]; // green sun
      const big = inTri(x, y, ...P(0.05, 0.9), ...P(0.42, 0.25), ...P(0.8, 0.9));
      const small = inTri(x, y, ...P(0.45, 0.9), ...P(0.68, 0.48), ...P(0.95, 0.9));
      const cap = inTri(x, y, ...P(0.33, 0.41), ...P(0.42, 0.25), ...P(0.51, 0.41));
      if (big || small) rgb = [255, 255, 255];
      if (cap) rgb = [212, 212, 212];
      const i = (y * size + x) * 4;
      px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2]; px[i + 3] = 255;
    }
  }
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

fs.writeFileSync("public/icons/icon-192.png", render(192, { maskable: false }));
fs.writeFileSync("public/icons/icon-512.png", render(512, { maskable: false }));
fs.writeFileSync("public/icons/maskable-512.png", render(512, { maskable: true }));
fs.writeFileSync("src/app/apple-icon.png", render(180, { maskable: true }));
console.log("icons written");
