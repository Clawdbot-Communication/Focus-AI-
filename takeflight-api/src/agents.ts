import crypto from 'node:crypto';
import type pg from 'pg';
import type { AgentUpsertBody } from './validation.js';

function newAgentId() {
  return `agt_${crypto.randomUUID().replace(/-/g, '')}`;
}

export async function upsertAgent(pool: pg.Pool, body: AgentUpsertBody) {
  const { agent, bookingLinks, routing, status, ghl } = body;

  // SLUG_CONFLICT rule: if slug exists and tied to different locationId -> 409
  const existing = await pool.query(
    'select id, ghl_location_id from agents where agent_slug = $1',
    [agent.agentSlug]
  );

  if (existing.rowCount > 0) {
    const row = existing.rows[0];
    if (
      ghl?.locationId &&
      row.ghl_location_id &&
      row.ghl_location_id !== ghl.locationId
    ) {
      const err = new Error('SLUG_CONFLICT');
      // @ts-expect-error tag
      err.statusCode = 409;
      throw err;
    }

    await pool.query(
      `update agents set
        allowed_domain=$2,
        business_name=$3,
        email=$4,
        phone=$5,
        ghl_location_id=$6,
        ghl_user_id=$7,
        external_user_id=$8,
        booking_url_primary=$9,
        booking_url_hotels=$10,
        booking_url_flights=$11,
        booking_url_cruises=$12,
        customer_api_base_url=$13,
        public_portal_base_url=$14,
        agent_portal_path=$15,
        provisioning_status=$16,
        website_status=$17,
        updated_at=now()
       where id=$1`,
      [
        row.id,
        agent.allowedDomain ?? null,
        agent.businessName,
        agent.contact.email,
        agent.contact.phone ?? null,
        ghl?.locationId ?? null,
        ghl?.userId ?? null,
        ghl?.externalUserId ?? null,
        bookingLinks.primary,
        bookingLinks.hotels ?? null,
        bookingLinks.flights ?? null,
        bookingLinks.cruises ?? null,
        routing.customerApiBaseUrl,
        routing.publicPortalBaseUrl,
        routing.agentPortalPath,
        status.provisioningStatus,
        status.websiteStatus
      ]
    );

    return {
      action: 'updated' as const,
      agentId: row.id,
      agentSlug: agent.agentSlug,
      allowedDomain: agent.allowedDomain ?? null
    };
  }

  const id = newAgentId();
  await pool.query(
    `insert into agents(
      id, agent_slug, allowed_domain, business_name, email, phone,
      ghl_location_id, ghl_user_id, external_user_id,
      booking_url_primary, booking_url_hotels, booking_url_flights, booking_url_cruises,
      customer_api_base_url, public_portal_base_url, agent_portal_path,
      provisioning_status, website_status
    ) values (
      $1,$2,$3,$4,$5,$6,
      $7,$8,$9,
      $10,$11,$12,$13,
      $14,$15,$16,
      $17,$18
    )`,
    [
      id,
      agent.agentSlug,
      agent.allowedDomain ?? null,
      agent.businessName,
      agent.contact.email,
      agent.contact.phone ?? null,
      ghl?.locationId ?? null,
      ghl?.userId ?? null,
      ghl?.externalUserId ?? null,
      bookingLinks.primary,
      bookingLinks.hotels ?? null,
      bookingLinks.flights ?? null,
      bookingLinks.cruises ?? null,
      routing.customerApiBaseUrl,
      routing.publicPortalBaseUrl,
      routing.agentPortalPath,
      status.provisioningStatus,
      status.websiteStatus
    ]
  );

  return {
    action: 'created' as const,
    agentId: id,
    agentSlug: agent.agentSlug,
    allowedDomain: agent.allowedDomain ?? null
  };
}
