// Lists every English string the app looks up with tr('…'), as { key: english } JSON, for translation.
import fs from 'fs';
import path from 'path';
const root = new URL('..', import.meta.url).pathname;
function keyOf(english) {
  const slug = english.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  if (slug.length <= 60) return `ui.${slug}`;
  let h = 0;
  for (const c of english) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `ui.${slug.slice(0, 50)}_${h.toString(36)}`;
}
function walk(d, out = []) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) { if (f.name !== 'node_modules') walk(p, out); } else if (/\.tsx?$/.test(p)) out.push(p);
  }
  return out;
}
const found = {};
for (const f of [...walk(path.join(root, 'app')), ...walk(path.join(root, 'src'))]) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\btr\('((?:[^'\\]|\\.)*)'\)/g)) {
    const en = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    found[keyOf(en)] = en;
  }
}
console.log(JSON.stringify(found, null, 2));
