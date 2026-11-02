import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const envFile = resolve(root, '.env');
const action = process.argv[2];
if (action === 'init') {
  if (existsSync(envFile)) {
    console.log('Existing configuration preserved. No changes made.');
    process.exit(0);
  }
  const id = randomBytes(8).toString('hex');
  const password = randomBytes(32).toString('hex');
  writeFileSync(envFile, [
    `COMPOSE_PROJECT_NAME=barbershop_${id}`,
    `INSTALLATION_ID=${id}`,
    `POSTGRES_PASSWORD=${password}`,
    'POSTGRES_PORT=55432',
    `DATABASE_URL=postgresql://barbershop:${password}@127.0.0.1:55432/barbershop`,
    `SESSION_SECRET=${randomBytes(32).toString('hex')}`,
    'BUSINESS_TIMEZONE=Europe/Athens',
    'MAILPIT_HTTP_PORT=58025',
    'MAILPIT_SMTP_PORT=51025',
    '',
  ].join('\n'), { flag: 'wx', mode: 0o600 });
  console.log('New local demo configuration created. Secrets are not printed.');
  process.exit(0);
}
const commands = {
  up: ['up', '-d', '--wait'],
  stop: ['stop'],
  status: ['ps'],
  check: ['exec', '-T', 'postgres', 'sh', '-c', 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U barbershop -d barbershop -v ON_ERROR_STOP=1 -c "SELECT current_database(), version();"'],
};
if (!commands[action]) throw new Error('Use init, up, stop, status or check. Destructive commands are not supported.');
if (!existsSync(envFile)) throw new Error('Run npm run infra:init first.');
const config = readFileSync(envFile, 'utf8');
if (!/^COMPOSE_PROJECT_NAME=barbershop_[a-f0-9]{16}$/m.test(config)) throw new Error('Unrecognized installation configuration.');
const candidates = [resolve(homedir(), 'Applications/Docker.app/Contents/Resources/bin/docker'), '/Applications/Docker.app/Contents/Resources/bin/docker'];
const docker = candidates.find(existsSync) ?? 'docker';
const result = spawnSync(docker, ['compose', '--project-directory', root, '--env-file', envFile, '-f', resolve(root, 'compose.yaml'), ...commands[action]], { cwd: root, stdio: 'inherit', env: { ...process.env, PATH: `${resolve(docker, '..')}:${process.env.PATH}` } });
if (result.error) { console.error(result.error.message); process.exit(1); }
process.exit(result.status ?? 1);
