import fs from 'fs';
import path from 'path';
import pg from 'pg';
import '../env';

const url = new URL(process.env.DATABASE_URL!);
url.searchParams.delete('sslmode');
const pool = new pg.Pool({
  connectionString: url.toString(),
  ...(process.env.DB_SSL === 'require' ? { ssl: { rejectUnauthorized: false } } : {}),
  connectionTimeoutMillis: 15_000,
  ...(process.env.DB_SCHEMA ? { options: `-c search_path=${process.env.DB_SCHEMA},public` } : {}),
});

function normalize(sql: string) {
  let text = sql.replace(/^\uFEFF/, '');
  const enums: string[] = [];
  text = text.replace(/CREATE TYPE "([^"]+)" AS ENUM \(([^;]*)\);/g, (_match, name, values) => {
    enums.push(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname='${name}') THEN CREATE TYPE "${name}" AS ENUM (${values}); END IF; END $$;`);
    return '';
  });
  text = text
    .replace(/CREATE TABLE "/g, 'CREATE TABLE IF NOT EXISTS "')
    .replace(/CREATE UNIQUE INDEX "/g, 'CREATE UNIQUE INDEX IF NOT EXISTS "')
    .replace(/CREATE INDEX "/g, 'CREATE INDEX IF NOT EXISTS "');
  return { enums, statements: text.split(';').map((s) => s.trim()).filter(Boolean) };
}

async function main() {
  const file = path.resolve(process.cwd(), 'schema-full.sql');
  const { enums, statements } = normalize(fs.readFileSync(file, 'utf8'));

  for (const statement of [...enums, ...statements]) {
    try {
      await pool.query(statement);
    } catch (error: any) {
      const message = String(error?.message || error);
      if (/already exists|duplicate key|duplicate object/i.test(message)) continue;
      console.error('❌', message.slice(0, 200), '\n>>>', statement.slice(0, 160));
      throw error;
    }
  }

  // Marque toutes les migrations comme appliquées pour éviter les re-exécutions
  const folders = fs.readdirSync(path.resolve(process.cwd(), 'prisma', 'migrations')).filter((name) =>
    fs.statSync(path.resolve(process.cwd(), 'prisma', 'migrations', name)).isDirectory(),
  );
  for (const folder of folders) {
    await pool.query(
      'INSERT INTO "_applied_migrations" (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
      [folder],
    );
  }
  console.log(`✅ Schéma appliqué (${statements.length + enums.length} instructions, ${folders.length} migrations marquées)`);
}

main()
  .catch(() => process.exit(1))
  .finally(() => pool.end());
