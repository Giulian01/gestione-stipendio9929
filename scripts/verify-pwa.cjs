const fs = require('fs');
const m = JSON.parse(fs.readFileSync('dist/manifest.webmanifest', 'utf8'));
console.log({ display: m.display, name: m.name, short_name: m.short_name, theme_color: m.theme_color });
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
for (const i of m.icons) {
  const b = fs.readFileSync('dist' + i.src);
  console.log(i.src, i.sizes, i.purpose, { png: b.subarray(0, 8).equals(PNG), w: b.readUInt32BE(16), h: b.readUInt32BE(20) });
}
const html = fs.readFileSync('dist/index.html', 'utf8');
console.log('manifest link:', html.includes('rel="manifest"'), 'sw.js:', fs.existsSync('dist/sw.js'));
JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
console.log('vercel.json valid');
