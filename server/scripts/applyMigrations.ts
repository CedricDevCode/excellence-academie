import fs from 'fs';
import path from 'path';
import pg from 'pg';
import '../env';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL absente');

const parsed = new URL(databaseUrl);
parsed.searchParams.delete('sslmode');
const pool = new pg.Pool({
  connectionString: parsed.toString(),
  ...(process.env.DB_SSL === 'require' ? { ssl: { rejectUnauthorized: false } } : {}),
  ...(process.env.DB_SCHEMA ? { options: `-c search_path=${process.env.DB_SCHEMA},public` } : {}),
  connectionTimeoutMillis: 15_000,
});

function statementsOf(sql: string): string[] {
  const blocks: string[] = [];
  let text = sql.replace(/^\uFEFF/, '');
  text = text.replace(/DO \$\$[\s\S]*?END \$\$;/g, (block) => {
    blocks.push(block);
    return '';
  });
  return [...blocks, ...text.split(';').map((s) => s.trim()).filter(Boolean)];
}

function ignorable(message: string) {
  return /already exists|duplicate key|duplicate object|does not exist|existe déjà|existe deja|n'existe pas/i.test(message);
}

async function main() {
  await pool.query(`CREATE TABLE IF NOT EXISTS "_applied_migrations" (
    "name" TEXT PRIMARY KEY,
    "applied_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const migrationsDir = path.resolve(process.cwd(), 'prisma', 'migrations');
  const folders = fs.readdirSync(migrationsDir)
    .filter((name) => fs.statSync(path.join(migrationsDir, name)).isDirectory())
    .sort();
  const filter = process.argv[2] || '';

  for (const folder of folders) {
    if (filter && !folder.includes(filter)) continue;
    const applied = await pool.query('SELECT 1 FROM "_applied_migrations" WHERE name=$1', [folder]);
    if (applied.rowCount) {
      console.log(`⏭️  ${folder}`);
      continue;
    }
    const file = path.join(migrationsDir, folder, 'migration.sql');
    if (!fs.existsSync(file)) continue;
    let failed = false;
    for (const statement of statementsOf(fs.readFileSync(file, 'utf8'))) {
      try {
        await pool.query(statement);
      } catch (error: any) {
        const message = String(error?.message || error);
        if (!ignorable(message)) {
          console.error(`❌ ${folder}: ${message.slice(0, 160)}\n>>> ${statement.slice(0, 120)}`);
          failed = true;
          break;
        }
      }
    }
    if (failed) throw new Error(`Migration ${folder} en échec`);
    await pool.query('INSERT INTO "_applied_migrations" (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [folder]);
    console.log(`✅ ${folder}`);
  }
}

main()
  .catch(() => process.exit(1))
  .finally(() => pool.end());
