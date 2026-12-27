// server/utils/buildTransactionWhere.js
export function buildTransactionWhere(userId, command) {
  const where = {
    userId, // Hard-scoped to authenticated user; never comes from the LLM
  };

  if (command.category) {
    where.category = {
      equals: command.category,
      mode: 'insensitive',
    };
  }

  if (command.minAmount !== null || command.maxAmount !== null) {
    where.amount = {};
    if (command.minAmount !== null) where.amount.gte = command.minAmount;
    if (command.maxAmount !== null) where.amount.lte = command.maxAmount;
  }

  if (command.startDate || command.endDate) {
    where.date = {};
    if (command.startDate) {
      where.date.gte = new Date(`${command.startDate}T00:00:00.000Z`);
    }
    if (command.endDate) {
      // End of day UTC so transactions on endDate are included
      where.date.lte = new Date(`${command.endDate}T23:59:59.999Z`);
    }
  }

  return where;
}