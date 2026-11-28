// Rebuilds img/*.jpg from img-b64/*.b64 (used when the repo holds images as text).
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'img-b64'), dst = path.join(__dirname, '..', 'img');
if (fs.existsSync(src)) {
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    if (!f.endsWith('.b64')) continue;
    const out = path.join(dst, f.slice(0, -4));
    if (!fs.existsSync(out)) fs.writeFileSync(out, Buffer.from(fs.readFileSync(path.join(src, f), 'utf8').trim(), 'base64'));
  }
}
