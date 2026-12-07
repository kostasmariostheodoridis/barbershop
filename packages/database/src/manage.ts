import { randomBytes, createHash } from 'node:crypto';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { hashPassword, createDatabase, createCatalogRepository } from './index.js';
const action = process.argv[2];
if (!['migrate', 'seed', 'verify', 'owner', 'demo'].includes(action ?? '')) throw new Error('Expected migrate, seed, verify, owner or demo.');
const url = URL.parse(process.env.DATABASE_URL ?? '');
const installationId = process.env.INSTALLATION_ID;
// These commands deliberately operate only against this local demo environment.
if (!url || !installationId || !/^[a-f0-9]{16}$/.test(installationId) || !['127.0.0.1', 'localhost'].includes(url.hostname) || url.pathname !== '/barbershop' || url.port !== (process.env.POSTGRES_PORT ?? '55432')) {
  throw new Error('Refusing unrecognized local installation target.');
}
const database = createDatabase(url.toString());
const client = await database.pool.connect().catch(async () => {
  await database.pool.end();
  throw new Error('Cannot connect to the local database. Start the isolated demo infrastructure first.');
});
try {
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(73100421)");
  if (action === 'migrate') {
    const tables = await client.query("SELECT to_regclass('public.installation') AS name");
    if (!tables.rows[0].name) {
      const existing = await client.query("SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'");
      if (existing.rows[0].count) throw new Error('Refusing to initialize a nonempty unrecognized database.');
    }
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    const dir = fileURLToPath(new URL('../migrations/', import.meta.url));
    for (const name of (await readdir(dir)).filter(n => n.endsWith('.sql')).sort()) {
      const source = await readFile(`${dir}/${name}`, 'utf8');
      const checksum = createHash('sha256').update(source).digest('hex');
      const previous = await client.query('SELECT checksum FROM schema_migrations WHERE name = $1', [name]);
      if (previous.rowCount) {
        if (previous.rows[0].checksum !== checksum) throw new Error('Applied migration was modified.');
      } else {
        await client.query(source);
        await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [name, checksum]);
      }
    }
    await client.query("INSERT INTO installation (installation_id, environment) VALUES ($1, 'demo') ON CONFLICT DO NOTHING", [installationId]);
  }
  const identity = await client.query('SELECT installation_id, environment FROM installation WHERE singleton');
  if (identity.rows[0]?.installation_id !== installationId || identity.rows[0]?.environment !== 'demo') throw new Error('Installation identity mismatch. Transaction rolled back.');
  if (action === 'demo') await client.query('SELECT pg_advisory_xact_lock(73100422)');
  let initializedDemo = false;
  if (action === 'seed' || action === 'demo') {
    const counts = await client.query('SELECT (SELECT count(*) FROM business_settings) + (SELECT count(*) FROM services) + (SELECT count(*) FROM employees) + (SELECT count(*) FROM customers) + (SELECT count(*) FROM appointments) AS total');
    if (Number(counts.rows[0].total) !== 0) {
      console.log(action === 'demo'
        ? 'Existing data preserved. For a fresh demo use a separate installation. For existing fictional data, configure the business schedule manually.'
        : 'Existing catalog preserved. Demo seed skipped.');
    } else {
      await client.query("INSERT INTO business_settings (name) VALUES ('Κουρείο')");
      const services = [ ['Ανδρικό κούρεμα', 30, 1500], ['Περιποίηση γενειάδας', 15, 800], ['Κούρεμα & γενειάδα', 45, 2000] ];
      for (const [order, service] of services.entries()) {
        await client.query('INSERT INTO services (name, duration_minutes, price_cents, display_order) VALUES ($1, $2, $3, $4)', [...service, order]);
      }
      await client.query("INSERT INTO employees (name, display_order) VALUES ('Νίκος — δοκιμαστικός κουρέας', 0), ('Γιώργος — δοκιμαστικός κουρέας', 1)");
      await client.query('INSERT INTO employee_services (employee_id, service_id) SELECT e.id, s.id FROM employees e CROSS JOIN services s');
      if (action === 'demo') {
        const existingSchedules = await client.query('SELECT 1 FROM weekly_schedules WHERE configured UNION ALL SELECT 1 FROM weekly_schedule_periods LIMIT 1');
        if (existingSchedules.rowCount) throw new Error('Existing schedules preserved. Initialize the demo in a fresh installation.');
        await client.query(`INSERT INTO weekly_schedule_periods(schedule_id, weekday, kind, start_minute, end_minute)
          SELECT id, day, 'work', 540, 1080 FROM weekly_schedules CROSS JOIN generate_series(1, 6) AS days(day)`);
        await client.query('UPDATE weekly_schedules SET configured = true, version = version + 1');
        initializedDemo = true;
      }
    }
  }
  if (action === 'owner' || initializedDemo) {
    const existing = await client.query("SELECT id FROM staff_users WHERE role = 'owner'");
    if (existing.rowCount) console.log('Existing owner preserved. No credentials changed.');
    else {
      const password = randomBytes(24).toString('base64url');
      const hash = await hashPassword(password);
      const dir = initializedDemo
        ? fileURLToPath(new URL('../../../.local/demo-owner/', import.meta.url))
        : join(homedir(), 'Library', 'Application Support', 'Barbershop-Master', installationId);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFile(`${dir}/owner-credentials.txt`, `Local demo only\nUsername: owner\nPassword: ${password}\n`, { flag: 'wx', mode: 0o600 });
      await client.query("INSERT INTO staff_users(username, password_hash, role) VALUES ('owner', $1, 'owner')", [hash]);
      console.log(initializedDemo
        ? 'Initial demo owner created. Read .local/demo-owner/owner-credentials.txt; do not share it.'
        : 'Initial owner created. Read owner-credentials.txt in the private Application Support folder; do not share it.');
    }
  }
  await client.query('COMMIT');
  if (action === 'verify') {
    const catalog = await createCatalogRepository(database)();
    assert.equal(catalog.business.isDemo, true);
    assert.ok(catalog.services.length > 0);
    // Test constraints in a transaction; every test row is rolled back.
    await client.query('BEGIN');
    for (const [duration, price] of [[0, 100], [30, -1]]) {
      await client.query('SAVEPOINT invalid_service');
      await assert.rejects(client.query("INSERT INTO services(name, duration_minutes, price_cents) VALUES ('Constraint test', $1, $2)", [duration, price]), (error: unknown) => (error as { code: string }).code === '23514');
      await client.query('ROLLBACK TO SAVEPOINT invalid_service');
    }
    await client.query('SAVEPOINT invalid_relation');
    await assert.rejects(client.query("INSERT INTO employee_services VALUES (gen_random_uuid(), gen_random_uuid())"), (error: unknown) => (error as { code: string }).code === '23503');
    await client.query('ROLLBACK TO SAVEPOINT invalid_relation');
    await client.query('ROLLBACK');
    console.log(`Verified catalog and database constraints: ${catalog.services.length} services, ${catalog.employees.length} employees.`);
  } else console.log(`Local database ${action} completed.`);
} catch (error) {
  await client.query('ROLLBACK');
  // Avoid printing driver details or connection credentials.
  console.error(error instanceof Error ? error.message : 'Database operation failed.');
  process.exitCode = 1;
} finally { client.release(); await database.pool.end(); }
