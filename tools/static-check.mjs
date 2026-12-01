import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
async function walk(dir){const result=[];for(const e of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())result.push(...await walk(p));else result.push(p);}return result;}
let js=0,json=0,imports=0;
for(const file of await walk('custom_components/nabu_macs')){
 if(!/\.(js|json)$/.test(file))continue;const source=await fs.readFile(file,'utf8');
 if(file.endsWith('.json')){JSON.parse(source);json++;continue;}
 const check=spawnSync(process.execPath,['--input-type=module','--check'],{input:source,encoding:'utf8'});if(check.status)throw Error(file+'\n'+check.stderr);js++;
 for(const m of source.matchAll(/(?:from\s*|import(?:WithVersion)?\s*\(\s*)["'](\.[^"']+)["']/g)){await fs.access(path.resolve(path.dirname(file),m[1].split('?')[0]));imports++;}
}
console.log(`PASS static: ${js} JavaScript, ${json} JSON, ${imports} relative imports`);
