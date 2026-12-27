// server/schemas/commandSchema.js
import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const FinanceCommandSchema = z.object({
  intent: z.enum(['FILTER_TRANSACTIONS', 'CATEGORY_SUMMARY', 'UNSUPPORTED']),
  category: z.string().trim().min(1).nullable(),
  minAmount: z.number().nonnegative().nullable(),
  maxAmount: z.number().nonnegative().nullable(),
  startDate: z.string().regex(isoDateRegex).nullable(), // YYYY-MM-DD
  endDate: z.string().regex(isoDateRegex).nullable(),     // YYYY-MM-DD
  explanation: z.string().trim().min(1),
});