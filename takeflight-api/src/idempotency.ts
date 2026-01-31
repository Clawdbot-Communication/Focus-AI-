import type pg from 'pg';
import { sha256Hex } from './security.js';

export type IdempotencyResult =
  | { kind: 'miss'; requestHash: string }
  | { kind: 'hit'; response: any }
  | { kind: 'conflict' };

export async function checkIdempotency(
  pool: pg.Pool,
  key: string,
  rawBody: string
): Promise<IdempotencyResult> {
  const requestHash = sha256Hex(rawBody);
  const existing = await pool.query(
    'select request_hash, response_json from idempotency_keys where key = $1',
    [key]
  );

  if (existing.rowCount === 0) return { kind: 'miss', requestHash };

  const row = existing.rows[0];
  if (row.request_hash === requestHash) return { kind: 'hit', response: row.response_json };
  return { kind: 'conflict' };
}

export async function storeIdempotency(
  pool: pg.Pool,
  key: string,
  requestHash: string,
  responseJson: any
) {
  await pool.query(
    `insert into idempotency_keys(key, request_hash, response_json)
     values ($1,$2,$3)
     on conflict (key) do nothing`,
    [key, requestHash, responseJson]
  );
}
