import express from 'express';
import { PrismaClient } from '@prisma/client';
import { FinanceCommandSchema } from '../../schemas/CommandSchema.js';
import { buildTransactionWhere } from '../../utils/buildTransactionWhere.js';
import { parseIntentWithLLM } from '../../utils/parseIntentwithLLM.js';
import { requireAuth } from '../middleware/auth.js'; // your existing httpOnly JWT middleware

const router = express.Router();
const prisma = new PrismaClient();

router.post('/', requireAuth, async (req, res) => {
  try {
    const { prompt } = req.body;
    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      return res.status(400).json({ error: 'Please provide a natural-language query.' });
    }
    if (prompt.length > 300) {
      return res.status(400).json({ error: 'Query must be 300 characters or fewer.' });
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const rawOutput = await parseIntentWithLLM(prompt.trim(), todayIso);

    const parsed = FinanceCommandSchema.safeParse(rawOutput);
    if (!parsed.success) {
      return res.status(502).json({
        error: 'Model output failed schema validation.',
        details: parsed.error.flatten(),
      });
    }

    const command = parsed.data;

    if (command.intent === 'UNSUPPORTED') {
      return res.status(200).json({
        command,
        results: [],
        summary: null,
      });
    }

    const where = buildTransactionWhere(req.user.userId, command);

    if (command.intent === 'CATEGORY_SUMMARY') {
      const aggregate = await prisma.transaction.aggregate({
        where,
        _sum: { amount: true },
        _count: { id: true },
      });

      return res.status(200).json({
        command,
        results: [],
        summary: {
          totalAmount: aggregate._sum.amount ? aggregate._sum.amount.toString() : '0.00',
          transactionCount: aggregate._count.id,
        },
      });
    }

    // Default: FILTER_TRANSACTIONS
    const transactions = await prisma.transaction.findMany({
      where,
      orderBy: { date: 'desc' },
      take: 100, // Safety cap
    });

    return res.status(200).json({
      command,
      results: transactions,
      summary: null,
    });
 } catch (err) {
    console.error('Error in POST /api/command:', err);
    if (err?.status === 503 || err?.message?.includes('UNAVAILABLE')) {
      return res.status(503).json({
        error: 'AI service is temporarily busy. Please try again in a moment.',
      });
    }
    return res.status(500).json({ error: 'Failed to process command.' });
  }
});

export default router;