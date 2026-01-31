import pg from 'pg';

const { Pool } = pg;

export function getPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  return new Pool({ connectionString: url });
}

export async function migrate(pool: pg.Pool) {
  // Minimal migrations; idempotent.
  await pool.query(`
    create table if not exists agents (
      id text primary key,
      agent_slug text unique not null,
      allowed_domain text unique,
      business_name text not null,
      email text not null,
      phone text,
      ghl_location_id text,
      ghl_user_id text,
      external_user_id text,
      booking_url_primary text not null,
      booking_url_hotels text,
      booking_url_flights text,
      booking_url_cruises text,
      customer_api_base_url text not null,
      public_portal_base_url text not null,
      agent_portal_path text not null,
      provisioning_status text not null,
      website_status text not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create index if not exists idx_agents_ghl_location_id on agents(ghl_location_id);
  `);

  await pool.query(`
    create table if not exists idempotency_keys (
      key text primary key,
      request_hash text not null,
      response_json jsonb not null,
      created_at timestamptz not null default now()
    );
  `);
}
