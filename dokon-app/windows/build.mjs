// Windows dasturini Linux'da yig'adi: bitta o'rnatish fayli — 32 va 64 bitli Windows 7, 8, 10, 11 uchun.
//   node build.mjs <ochilgan electron-win32-ia32 papkasi> <chiqish papkasi>
// Kerak: npm i (dokon-app da), makensis
import fs from 'fs'; import path from 'path'; import {execFileSync} from 'child_process'; import {fileURLToPath} from 'url';
import {createPackage} from '@electron/asar'; import * as ResEdit from 'resedit';
const W = path.dirname(fileURLToPath(import.meta.url)), DOKON = path.join(W, '../../dokon'), [EL, OUT] = process.argv.slice(2).map(p => path.resolve(p));
if (!OUT) throw new Error('node build.mjs <electron papkasi> <chiqish papkasi>');
const VER = JSON.parse(fs.readFileSync(path.join(DOKON, 'version.json'), 'utf8')).version, PV = JSON.parse(fs.readFileSync(path.join(W, 'package.json'), 'utf8')).version, elv = fs.readFileSync(path.join(EL, 'version'), 'utf8').trim();
if (!/^v?22\./.test(elv)) throw new Error(`Electron ${elv}: Windows 7 va 8 uchun 22-versiya kerak`);
execFileSync('node', [path.join(W, '../versiya.mjs'), 'tekshir'], {stdio: 'inherit'});
const APP = path.join(OUT, 'dastur'), SRC = path.join(OUT, 'manba'); for (const d of [APP, SRC]) { fs.rmSync(d, {recursive: true, force: true}); fs.mkdirSync(d, {recursive: true}) }

// 1. dastur fayllari -> app.asar
for (const f of ['main.js', 'preload.js', 'package.json', 'ikonka.png']) fs.copyFileSync(path.join(W, f), path.join(SRC, f));
fs.cpSync(DOKON, path.join(SRC, 'dokon'), {recursive: true, filter: f => !/README\.md$|\/sw\.js$/.test(f)});
fs.cpSync(EL, APP, {recursive: true}); fs.rmSync(path.join(APP, 'resources/default_app.asar'), {force: true});
for (const f of fs.readdirSync(path.join(APP, 'locales'))) if (!/^(en-US|ru)\.pak$/.test(f)) fs.rmSync(path.join(APP, 'locales', f));
await createPackage(SRC, path.join(APP, 'resources/app.asar'));

// 2. exe: nomi, ikonkasi, versiyasi
const EXE = path.join(APP, 'PASO Dokon.exe'); fs.renameSync(path.join(APP, 'electron.exe'), EXE);
const exe = ResEdit.NtExecutable.from(fs.readFileSync(EXE)), res = ResEdit.NtExecutableResource.from(exe), LANG = 1033, CP = 1200;
const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(W, 'ikonka.ico'))), g = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)[0];
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, ico.icons.map(i => i.data));
const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0], n = PV.split('.').map(Number); vi.setFileVersion(...n, 0); vi.setProductVersion(...n, 0);
for (const l of vi.getAvailableLanguages()) vi.removeAllStringValues(l);
vi.setStringValues({lang: LANG, codepage: CP}, {ProductName: "PASO Do'kon", FileDescription: "PASO Do'kon", CompanyName: 'PASO', LegalCopyright: 'PASO', InternalName: 'PASO Dokon', OriginalFilename: 'PASO Dokon.exe', FileVersion: PV, ProductVersion: PV}); vi.outputToResourceEntries(res.entries);
res.outputResource(exe); fs.writeFileSync(EXE, Buffer.from(exe.generate()));

// 3. o'rnatish fayli
const kb = Math.round(+execFileSync('du', ['-sk', APP]).toString().split('\t')[0]), SETUP = path.join(OUT, `PASO-Dokon-${PV}.exe`);
execFileSync('makensis', ['-V2', '-INPUTCHARSET', 'UTF8', `-DVER=${PV}`, `-DKB=${kb}`, `-DSRC=${APP}`, `-DOUT=${SETUP}`, `-DIKON=${path.join(W, 'ikonka.ico')}`, path.join(W, 'installer.nsi')], {stdio: 'inherit'});
console.log(`${SETUP}  ${(fs.statSync(SETUP).size / 1048576).toFixed(1)} MB  (dastur ${VER}, ochilganda ${Math.round(kb / 1024)} MB)`);
