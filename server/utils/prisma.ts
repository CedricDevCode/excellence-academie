import '../env';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL;

function isLocalHost(url: string): boolean {
  try {
    const hostname = new URL(url).hostname;
    return ['localhost', '127.0.0.1', '::1'].includes(hostname);
  } catch {
    return false;
  }
}

// Détection Neon : le pooler Neon nécessite pgbouncer=true + connection_limit=1
function isNeonHost(url: string): boolean {
  const host = url.replace(/^[a-z]+:\/\/[^:@/]*:[^@]*@/, '').split('/')[0];
  return host.includes('-pooler.') && host.endsWith('.neon.tech');
}

const schemaOptions = process.env.DB_SCHEMA
  ? { options: `-c search_path=${process.env.DB_SCHEMA},public` }
  : {};

function buildAdapter(dbUrl: string): PrismaPg {
  const schema = process.env.DB_SCHEMA || new URL(dbUrl).searchParams.get('schema') || 'public';

  // Certains hébergeurs exigent SSL, d'autres le refusent. DB_SSL=require
  // force SSL (certificat auto-signé accepté) ; par défaut on laisse le
  // pilote négocier avec la chaîne de connexion.
  const forceSsl = process.env.DB_SSL === 'require';
  if (forceSsl || (!isLocalHost(dbUrl) && process.env.DB_SSL === 'require')) {
    const parsed = new URL(dbUrl);
    parsed.searchParams.delete('sslmode');
    const pool = new pg.Pool({
      connectionString: parsed.toString(),
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 10_000,
      max: isNeonHost(dbUrl) ? 1 : 5,
      ...schemaOptions,
    });
    return new PrismaPg(pool, { schema });
  }
  if (isNeonHost(dbUrl)) {
    const pool = new pg.Pool({ connectionString: dbUrl, ...schemaOptions });
    return new PrismaPg(pool, { schema });
  }
  return new PrismaPg({ connectionString: dbUrl, ...schemaOptions }, { schema });
}

const adapter = databaseUrl ? buildAdapter(databaseUrl) : undefined;

export const prisma = new PrismaClient(
  adapter
    ? { adapter }
    : undefined
);

export default prisma;
