import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir,writeFile,readFile,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
const [destination,portText]=process.argv.slice(2);const base=Number(portText);
if(!destination||!Number.isInteger(base)||base<1024||base>65000)throw new Error('Usage: npm run client:create -- /absolute/new/folder PORT_BASE (1024-65000)');
const parent=await realpath(dirname(resolve(destination))),target=resolve(parent,resolve(destination).split('/').at(-1));
if(target===root||!relative(root,target).startsWith('..'))throw new Error('Destination must be outside the master');
const files=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const allowed=files.filter(path=>!path.split('/').some(part=>part.startsWith('.')&&part!=='.gitignore')&&!/\.(log|dump|gz|csv|sqlite|db|png|jpg|pdf)$/i.test(path)&&!path.includes('node_modules/')&&!path.endsWith('tsbuildinfo'));
for(const file of allowed){if(!(await lstat(resolve(root,file))).isFile())throw new Error('Non-regular source file rejected');}
await mkdir(target,{mode:0o700});
for(const file of allowed){const path=resolve(target,file);await mkdir(dirname(path),{recursive:true});await writeFile(path,await readFile(resolve(root,file)),{flag:'wx'});}
const id=randomBytes(8).toString('hex'),password=randomBytes(32).toString('hex');
const config=`COMPOSE_PROJECT_NAME=barbershop_${id}\nINSTALLATION_ID=${id}\nPOSTGRES_PASSWORD=${password}\nPOSTGRES_PORT=${base}\nDATABASE_URL=postgresql://barbershop:${password}@127.0.0.1:${base}/barbershop\nSESSION_SECRET=${randomBytes(32).toString('hex')}\nMAILPIT_HTTP_PORT=${base+1}\nMAILPIT_SMTP_PORT=${base+2}\nAPI_PORT=${base+3}\nWEB_PORT=${base+4}\nWEB_ORIGIN=http://127.0.0.1:${base+4}\n`;
await writeFile(resolve(target,'.env'),config,{flag:'wx',mode:0o600});
await writeFile(resolve(target,'apps/web/.env.local'),`API_INTERNAL_URL=http://127.0.0.1:${base+3}\nWEB_ORIGIN=http://127.0.0.1:${base+4}\n`,{flag:'wx',mode:0o600});
await writeFile(resolve(target,'INSTALLATION.md'),`# Independent local installation\n\nID: ${id}\n\nRun npm ci, npm run infra:up, npm run db:migrate, npm run client:initialize, npm run auth:init. Then run npm run dev:api and npm run client:web in separate terminals.\n\nLocal web: http://127.0.0.1:${base+4}\nMailpit: http://127.0.0.1:${base+1}\n\nNo catalog, customers, appointments, sessions, credentials or database volumes were copied. Enter the business-specific catalog and employees separately. Do not run db:seed for a clean installation. Ports must be free. Existing targets are never overwritten. Local development only.\n`,{flag:'wx'});
console.log('Independent source folder and fresh local configuration created. No services started and no master data changed.');
