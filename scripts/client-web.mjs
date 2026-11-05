import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));process.loadEnvFile(root+'.env');
const port=Number(process.env.WEB_PORT??3000);if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid web port');
const child=spawn(process.execPath,[root+'node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port',String(port)],{cwd:root+'apps/web',stdio:'inherit',env:{...process.env,WATCHPACK_POLLING:'true'}});child.on('exit',code=>process.exit(code??1));
