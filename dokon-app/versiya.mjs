// dokon/version.json ichidagi fayllar ro'yxatini (sha256) yangilaydi.
// Windows va Android dasturlari saytdan shu ro'yxat bo'yicha o'zini yangilaydi: faqat o'zgargan fayl olinadi va nazorat summasi tekshiriladi.
//   node versiya.mjs           — yozadi
//   node versiya.mjs tekshir   — eskirgan bo'lsa xato bilan chiqadi
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import {fileURLToPath} from 'url';
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '../dokon'), VF = path.join(D, 'version.json');
const KERAKMAS = /\.md$|^sw\.js$|^version\.json$/;
const ls = d => fs.readdirSync(path.join(D, d), {withFileTypes: true}).flatMap(e => e.isDirectory() ? ls(path.posix.join(d, e.name)) : [path.posix.join(d, e.name)]);
const files = Object.fromEntries(ls('').filter(f => !KERAKMAS.test(f)).sort().map(f => [f, crypto.createHash('sha256').update(fs.readFileSync(path.join(D, f))).digest('hex')]));
const v = JSON.parse(fs.readFileSync(VF, 'utf8')), eski = JSON.stringify(v.files), yangi = JSON.stringify(files);
if (process.argv[2] === 'tekshir') { if (eski !== yangi) { console.error("version.json eskirgan: node dokon-app/versiya.mjs"); process.exit(1) } }
else if (eski !== yangi) { v.files = files; fs.writeFileSync(VF, JSON.stringify(v, null, 2) + '\n') }
console.log(`${v.version}: ${Object.keys(files).length} ta fayl`);
