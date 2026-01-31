import Fastify from 'fastify';
import { getPool, migrate } from './db.js';
import { AgentUpsertSchema } from './validation.js';
import { assertFreshTimestamp, hmacSha256Hex, timingSafeEqualHex } from './security.js';
import { checkIdempotency, storeIdempotency } from './idempotency.js';
import { upsertAgent } from './agents.js';

const app = Fastify({
  logger: true,
  // Needed to access raw body for HMAC.
  bodyLimit: 1024 * 1024
});

const pool = getPool();
await migrate(pool);

app.addContentTypeParser('application/json', { parseAs: 'string' }, function (req, body, done) {
  done(null, body);
});

app.post('/v1/agents/upsert', async (req, reply) => {
  const rawBody = req.body as unknown as string;

  const tsHeader = req.headers['x-tf-timestamp'];
  const sigHeader = req.headers['x-tf-signature'];
  const idemKey = req.headers['x-idempotency-key'];

  if (!tsHeader || !sigHeader) {
    return reply.code(401).send({ ok: false, error: 'SIGNATURE_REQUIRED' });
  }
  if (!idemKey) {
    return reply.code(400).send({ ok: false, error: 'VALIDATION_ERROR', details: [{ path: ['headers','X-Idempotency-Key'], message: 'required' }] });
  }

  const tsSeconds = Number(Array.isArray(tsHeader) ? tsHeader[0] : tsHeader);
  if (!Number.isFinite(tsSeconds)) {
    return reply.code(400).send({ ok: false, error: 'VALIDATION_ERROR', details: [{ path: ['headers','X-TF-Timestamp'], message: 'must be unix seconds' }] });
  }

  try {
    assertFreshTimestamp(tsSeconds, 300);
  } catch {
    return reply.code(401).send({ ok: false, error: 'TIMESTAMP_OUT_OF_RANGE' });
  }

  const secret = process.env.TAKE_FLIGHT_HMAC_SECRET;
  if (!secret) {
    return reply.code(500).send({ ok: false, error: 'INTERNAL_ERROR' });
  }

  const msg = `${tsSeconds}.${rawBody}`;
  const expected = hmacSha256Hex(secret, msg);
  const provided = Array.isArray(sigHeader) ? sigHeader[0] : String(sigHeader);
  if (!timingSafeEqualHex(expected, provided)) {
    return reply.code(401).send({ ok: false, error: 'SIGNATURE_INVALID' });
  }

  const key = Array.isArray(idemKey) ? idemKey[0] : String(idemKey);
  const idem = await checkIdempotency(pool, key, rawBody);
  if (idem.kind === 'hit') {
    return reply.code(200).send(idem.response);
  }
  if (idem.kind === 'conflict') {
    return reply.code(409).send({ ok: false, error: 'IDEMPOTENCY_CONFLICT' });
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return reply.code(400).send({ ok: false, error: 'VALIDATION_ERROR', details: [{ path: ['body'], message: 'invalid JSON' }] });
  }

  const validated = AgentUpsertSchema.safeParse(parsed);
  if (!validated.success) {
    return reply.code(400).send({ ok: false, error: 'VALIDATION_ERROR', details: validated.error.issues.map(i => ({ path: i.path, message: i.message })) });
  }

  try {
    const upsert = await upsertAgent(pool, validated.data);
    const responseJson = {
      ok: true,
      action: upsert.action,
      agentId: upsert.agentId,
      agentSlug: upsert.agentSlug,
      allowedDomain: upsert.allowedDomain,
      routing: {
        customerApiBaseUrl: validated.data.routing.customerApiBaseUrl,
        agentPortalUrl: `${validated.data.routing.publicPortalBaseUrl}/a/${validated.data.agent.agentSlug}`
      }
    };

    await storeIdempotency(pool, key, idem.requestHash, responseJson);
    return reply.code(200).send(responseJson);
  } catch (e: any) {
    const code = e?.statusCode;
    const msg = e?.message;
    if (code === 409 && msg === 'SLUG_CONFLICT') {
      return reply.code(409).send({ ok: false, error: 'SLUG_CONFLICT' });
    }

    req.log.error({ err: e }, 'INTERNAL_ERROR');
    return reply.code(500).send({ ok: false, error: 'INTERNAL_ERROR' });
  }
});

app.get('/health', async () => ({ ok: true }));

const port = Number(process.env.PORT ?? 8787);
await app.listen({ port, host: '0.0.0.0' });
