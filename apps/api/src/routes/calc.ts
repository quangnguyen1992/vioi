// Public calculators (website tools, no sign-in): loan schedule and home affordability. Stateless, nothing is
// stored or logged beyond the request line. Rate-limited per client IP; inputs are bounded (months <= 600) so
// one request is a bounded amount of BigInt work.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { affordability, loanSchedule } from '@vioi/finance-core';

const MONEY = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER } as const;
const POSITIVE = { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER } as const;
const PCT = { type: 'string', pattern: '^\\d{1,3}(\\.\\d{1,6})?$' } as const;
const MONTHS = { type: 'integer', minimum: 1, maximum: 600 } as const;

export function calcRoutes(app: FastifyInstance, { rate }: { rate: (req: FastifyRequest) => void | Promise<void> }) {
  app.post('/v1/calc/loan-schedule', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['principal', 'rate', 'months'], properties: {
      principal: POSITIVE, rate: PCT, months: MONTHS, method: { enum: ['annuity', 'equal-principal'] } } } },
  }, async req => {
    await rate(req);
    const b = req.body as { principal: number; rate: string; months: number; method?: string };
    return loanSchedule(b.principal, b.rate, b.months, b.method ?? 'annuity');
  });

  app.post('/v1/calc/affordability', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['price', 'cash', 'reserve', 'income', 'living', 'other', 'feePct', 'rate', 'months'], properties: {
      price: POSITIVE, cash: MONEY, reserve: MONEY, income: POSITIVE, living: MONEY, other: MONEY, feePct: PCT, rate: PCT, months: MONTHS } } },
  }, async req => {
    await rate(req);
    return affordability(req.body as Parameters<typeof affordability>[0]);
  });
}
