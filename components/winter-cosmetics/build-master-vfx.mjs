/** Build exact frozen Master visual-only renderer closure. Run from any path:
 * node components/winter-cosmetics/build-master-vfx.mjs <verified-Master-source-directory>
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const master = process.argv[2] && path.resolve(process.argv[2]);
if (!master) throw Error('Provide verified frozen Master Source Assets source directory.');
const requested = [
  'visual-v61/Aura61.tsx','visual-v61/types.ts','visual-v61/weather.ts','visual-v61/ice.ts','visual-v61/champion.ts','visual-v61/mythic.ts',
  'visual-v6/trails','visual-v62/trails','visual-v63/trails','token-trails/types.ts'
];
const temp = await fs.mkdtemp(path.join(here, '.vfx-build-'));
try {
 const sources = {};
 const sha = bytes => createHash('sha256').update(bytes).digest('hex');
 async function copy(source, relative) {
   const info = await fs.stat(source);
   if (info.isDirectory()) {
     for (const entry of (await fs.readdir(source)).sort()) await copy(path.join(source, entry), path.join(relative, entry));
     return;
   }
   if (!/\.(tsx?|json)$/.test(relative)) return;
   const dest = path.join(temp, relative);
   const bytes = await fs.readFile(source);
   sources[relative] = sha(bytes);
   await fs.mkdir(path.dirname(dest), { recursive: true });
   if (relative === 'visual-v63/trails/textures.ts') {
     const original = "(import.meta.env?.BASE_URL??'/')+'vfx/v63/'";
     if (!bytes.toString().includes(original)) throw Error('Unexpected Master path resolver');
     await fs.writeFile(dest, bytes.toString().replace(original, "'/art/cosmetics/v6/effects/'"));
   } else await fs.writeFile(dest, bytes);
 }
 for (const item of requested) await copy(path.join(master, 'components', item), item);
 await fs.writeFile(path.join(temp,'tsconfig.json'), JSON.stringify({
     compilerOptions: { target:'ES2022',module:'ESNext', moduleResolution:'Bundler',jsx:'react-jsx',strict:true,
       skipLibCheck:true, noEmitOnError:true, declaration:true, rootDir:'.', outDir:'../master-vfx', lib:['ES2022','DOM','DOM.Iterable'] },
     include: ['**/*.ts','**/*.tsx']
 }));
 const run=spawnSync(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'-p',path.join(temp,'tsconfig.json')], {stdio:'inherit'});
 if(run.status!==0) throw Error('Master effect build failed');
 const assetRoot=path.join(root,'public/art/cosmetics/v6/effects');
 await fs.mkdir(assetRoot,{recursive:true});
 const textures={};
 for(const file of ['optical-flipbook.png','forged-optics.webp']){
   const b=await fs.readFile(path.join(master,'public/vfx/v63',file));
   textures[file]=sha(b);
   await fs.writeFile(path.join(assetRoot,file),b);
 }
 await fs.writeFile(path.join(here,'vfx-source-integrity.json'),JSON.stringify({
  source: 'FootballRace_FINAL_SOURCE_ASSETS.zip / source/components (only resolver path substituted)', sources,textures
 },null,2)+'\n');
} finally { await fs.rm(temp,{recursive:true,force:true}); }
