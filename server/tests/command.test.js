// server/tests/command.test.js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import * as llmUtils from '../utils/parseIntentwithLLM.js';
import { buildTransactionWhere } from '../utils/buildTransactionWhere.js';

const { mockFindMany, mockAggregate } = vi.hoisted(() => ({
  mockFindMany: vi.fn(),
  mockAggregate: vi.fn(),
}));

vi.mock('@prisma/client', () => {
  return {
    PrismaClient: vi.fn(function () {
      return {
        transaction: {
          findMany: mockFindMany,
          aggregate: mockAggregate,
        },
      };
    }),
  };
});

// Mock auth middleware to inject a fixed userId
vi.mock('../src/middleware/auth.js', () => ({
  requireAuth: (req, res, next) => {
    if (req.headers['x-test-unauth'] === 'true') {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    req.user = { userId: 'user-123' };
    next();
  },
}));

let parseSpy;

describe('POST /api/command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    parseSpy=vi.spyOn(llmUtils, 'parseIntentWithLLM');
  });

  it('returns 401 when unauthenticated without calling the LLM', async () => {
    const res = await request(app)
      .post('/api/command')
      .set('x-test-unauth', 'true')
      .send({ prompt: 'Show dining expenses' });

    expect(res.status).toBe(401);
    expect(parseSpy).not.toHaveBeenCalled();
  });

  it('returns 400 for empty or oversized prompts', async () => {
    const emptyRes = await request(app).post('/api/command').send({ prompt: '   ' });
    expect(emptyRes.status).toBe(400);

    const longRes = await request(app).post('/api/command').send({ prompt: 'a'.repeat(301) });
    expect(longRes.status).toBe(400);

    expect(parseSpy).not.toHaveBeenCalled();
  });

  it('returns 502 if the LLM returns invalid JSON shape (e.g. bad date)', async () => {
    parseSpy.mockResolvedValue({
      intent: 'FILTER_TRANSACTIONS',
      category: 'Dining',
      minAmount: null,
      maxAmount: null,
      startDate: 'last-month', // Fails ISO YYYY-MM-DD regex
      endDate: null,
      explanation: 'Bad date test',
    });

    const res = await request(app)
      .post('/api/command')
      .send({ prompt: 'Dining last month' });

    expect(res.status).toBe(502);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it('returns 200 with empty results for UNSUPPORTED intents (read-only safety)', async () => {
    parseSpy.mockResolvedValue({
      intent: 'UNSUPPORTED',
      category: null,
      minAmount: null,
      maxAmount: null,
      startDate: null,
      endDate: null,
      explanation: 'Cannot delete or modify transactions.',
    });

    const res = await request(app)
      .post('/api/command')
      .send({ prompt: 'Delete all my dining transactions' });

    expect(res.status).toBe(200);
    expect(res.body.command.intent).toBe('UNSUPPORTED');
    expect(res.body.results).toEqual([]);
    expect(mockFindMany).not.toHaveBeenCalled();
    expect(mockAggregate).not.toHaveBeenCalled();
  });

  it('aggregates CATEGORY_SUMMARY scoped strictly to req.user.id', async () => {
    parseSpy.mockResolvedValue({
      intent: 'CATEGORY_SUMMARY',
      category: 'Dining',
      minAmount: null,
      maxAmount: null,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      explanation: 'Total dining spend in November 2026.',
    });
    mockAggregate.mockResolvedValue({
      _sum: { amount: { toString: () => '142.50' } },
      _count: { id: 4 },
    });

    const res = await request(app)
      .post('/api/command')
      .send({ prompt: 'How much did I spend on dining in November?' });

    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({
      totalAmount: '142.50',
      transactionCount: 4,
    });
    expect(mockAggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-123' }),
      })
    );
  });

  it('filters transactions and caps results at 100', async () => {
    parseSpy.mockResolvedValue({
      intent: 'FILTER_TRANSACTIONS',
      category: 'Dining',
      minAmount: 40,
      maxAmount: null,
      startDate: null,
      endDate: null,
      explanation: 'Dining transactions of $40 or more.',
    });
    mockFindMany.mockResolvedValue([{ id: 'tx-1', amount: '55.00', category: 'Dining' }]);

    const res = await request(app)
      .post('/api/command')
      .send({ prompt: 'Show dining expenses over $40' });

    expect(res.status).toBe(200);
    expect(res.body.results).toHaveLength(1);
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-123', amount: { gte: 40 } }),
        take: 100,
      })
    );
  });
});

describe('buildTransactionWhere', () => {
  it('always scopes queries to the passed userId', () => {
    const where = buildTransactionWhere('user-999', {
      category: 'Groceries',
      minAmount: 10,
      maxAmount: 100,
      startDate: '2026-12-01',
      endDate: '2026-12-22',
    });

    expect(where.userId).toBe('user-999');
    expect(where.category).toEqual({ equals: 'Groceries', mode: 'insensitive' });
    expect(where.amount).toEqual({ gte: 10, lte: 100 });
    expect(where.date.gte).toEqual(new Date('2026-12-01T00:00:00.000Z'));
    expect(where.date.lte).toEqual(new Date('2026-12-22T23:59:59.999Z'));
  });
});