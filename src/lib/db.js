import { PrismaClient } from '@prisma/client';

/**
 * Resolves the PostgreSQL connection string for Prisma Client runtime.
 *
 * - On Netlify production (NETLIFY=true): strictly requires a valid PostgreSQL
 *   connection string in DATABASE_URL (Supabase Transaction Pooler, port 6543,
 *   with ?pgbouncer=true&sslmode=require). Fails closed if missing or SQLite.
 * - Locally: uses DATABASE_URL (PostgreSQL) from .env.local. Fails clearly if
 *   missing or pointing to a SQLite file URL, since Prisma Client is now
 *   generated for PostgreSQL.
 */
function resolveDatabaseUrl() {
  const url = process.env.DATABASE_URL;

  if (!url || !url.trim()) {
    throw new Error(
      '[DATABASE CONFIGURATION ERROR] DATABASE_URL is missing. ' +
      'Set DATABASE_URL to your Supabase PostgreSQL Transaction Pooler URI ' +
      '(port 6543, ?pgbouncer=true&sslmode=require).'
    );
  }

  const trimmed = url.trim().replace(/^["']|["']$/g, '');

  if (trimmed.startsWith('file:')) {
    throw new Error(
      '[DATABASE CONFIGURATION ERROR] SQLite file URL detected in DATABASE_URL, ' +
      'but this application is configured for PostgreSQL (Supabase).'
    );
  }

  if (!trimmed.startsWith('postgresql://') && !trimmed.startsWith('postgres://')) {
    throw new Error(
      '[DATABASE CONFIGURATION ERROR] DATABASE_URL must start with postgresql:// or postgres://.'
    );
  }

  return trimmed;
}

const globalForPrisma = globalThis;

function createPrismaClient() {
  const dbUrl = resolveDatabaseUrl();
  return new PrismaClient({
    datasources: {
      db: {
        url: dbUrl,
      },
    },
  });
}

// Single Prisma client instance reused across warm serverless invocations.
// Lazily initialized on first access so importing @/lib/db during build-time
// page-data collection never throws when DATABASE_URL is absent.
function getPrismaClient() {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

export const db = new Proxy(
  {},
  {
    get(_target, prop) {
      if (prop === 'then') return undefined;
      const client = getPrismaClient();
      const value = client[prop];
      return typeof value === 'function' ? value.bind(client) : value;
    },
  }
);

export default db;
