import { z } from 'zod';

export const AgentUpsertSchema = z.object({
  agent: z.object({
    agentSlug: z.string().regex(/^[a-z0-9-]{3,60}$/),
    allowedDomain: z.string().min(1).optional(),
    businessName: z.string().min(1),
    contact: z.object({
      email: z.string().email(),
      phone: z.string().min(1).optional()
    })
  }),
  ghl: z.object({
    locationId: z.string().min(1).optional(),
    userId: z.string().min(1).optional(),
    externalUserId: z.string().min(1).optional()
  }).optional().default({}),
  routing: z.object({
    customerApiBaseUrl: z.string().url(),
    publicPortalBaseUrl: z.string().url(),
    agentPortalPath: z.string().min(1)
  }),
  bookingLinks: z.object({
    primary: z.string().url().refine((u) => u.startsWith('https://'), 'primary must be https'),
    hotels: z.string().url().optional(),
    flights: z.string().url().optional(),
    cruises: z.string().url().optional()
  }),
  status: z.object({
    provisioningStatus: z.enum(['PROVISIONED', 'READY', 'FAILED']),
    websiteStatus: z.enum(['DRAFT_READY', 'PUBLISHED', 'DOMAIN_PENDING'])
  }),
  metadata: z.object({
    source: z.string().optional().default('make'),
    version: z.string().min(1)
  }).optional().default({ source: 'make', version: 'v1' })
}).superRefine((data, ctx) => {
  const expected = `/a/${data.agent.agentSlug}`;
  if (data.routing.agentPortalPath !== expected) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `routing.agentPortalPath must equal "${expected}"`, path: ['routing', 'agentPortalPath'] });
  }
});

export type AgentUpsertBody = z.infer<typeof AgentUpsertSchema>;
