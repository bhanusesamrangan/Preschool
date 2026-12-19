import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {Pool, PoolClient} from 'pg';
import {env} from './env.js';
import {ensureAllSessionPartitions} from '../db/sessionPartitions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const pool = new Pool({
  connectionString: env.databaseUrl,
});

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureSchema(): Promise<void> {
  const schemaPath = path.resolve(__dirname, '../../../db/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  await pool.query(sql);
  await withTransaction(async (client) => {
    await ensureAllSessionPartitions(client);
  });
}
