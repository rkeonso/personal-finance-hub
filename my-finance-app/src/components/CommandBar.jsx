import { useState } from 'react';

const EXAMPLE_PROMPTS = [
  'Show dining expenses over $40',
  'How much did I spend on groceries last month?',
  'Delete all my transactions', // Great for demoing read-only safety
];

const INTENT_STYLES = {
  FILTER_TRANSACTIONS: {
    label: 'Filter Transactions',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  CATEGORY_SUMMARY: {
    label: 'Category Summary',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  UNSUPPORTED: {
    label: 'Read-Only Guardrail',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

function formatCurrency(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return '$0.00';
  return num.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function CommandBar({ apiBaseUrl = import.meta.env.VITE_API_URL || '' }) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [response, setResponse] = useState(null);

  async function runCommand(inputPrompt) {
    const trimmed = inputPrompt.trim();
    if (!trimmed) return;

    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${apiBaseUrl}/api/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // Sends httpOnly JWT cookie
        body: JSON.stringify({ prompt: trimmed }),
      });

      const data = await res.json();

      if (!res.ok) {
        setResponse(null);
        setError(data.error || 'Something went wrong while running your query.');
        return;
      }

      setResponse(data);
    } catch {
      setResponse(null);
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    runCommand(prompt);
  }

  function handleExampleClick(example) {
    setPrompt(example);
    runCommand(example);
  }

  function handleClear() {
    setPrompt('');
    setResponse(null);
    setError('');
  }

  const intentMeta = response?.command?.intent
    ? INTENT_STYLES[response.command.intent] || INTENT_STYLES.UNSUPPORTED
    : null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Finance Command Bar
          </h2>
          <p className="text-xs text-slate-500">
            Ask a read-only question about your transactions in plain English.
          </p>
        </div>
        {(response || error) && (
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            Clear
          </button>
        )}
      </div>

      {/* Input form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={300}
          placeholder='e.g. "Show dining expenses over $40 from last month"'
          aria-label="Natural language financial query"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Analyzing…' : 'Ask'}
        </button>
      </form>

      {/* Quick example chips */}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {EXAMPLE_PROMPTS.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => handleExampleClick(example)}
            disabled={loading}
            className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            {example}
          </button>
        ))}
      </div>

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Results area */}
      {response && (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          {/* Interpretation badge + explanation */}
          <div className="flex flex-wrap items-center gap-2">
            {intentMeta && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${intentMeta.className}`}
              >
                {intentMeta.label}
              </span>
            )}
            <p className="text-sm text-slate-700">
              {response.command.explanation}
            </p>
          </div>

          {/* 1. CATEGORY_SUMMARY card */}
          {response.command.intent === 'CATEGORY_SUMMARY' && response.summary && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-emerald-700">
                {response.command.category || 'Matching'} Total
              </div>
              <div className="mt-1 text-2xl font-semibold text-slate-900">
                {formatCurrency(response.summary.totalAmount)}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Across {response.summary.transactionCount}{' '}
                {response.summary.transactionCount === 1
                  ? 'transaction'
                  : 'transactions'}
                {response.command.startDate && response.command.endDate
                  ? ` (${response.command.startDate} to ${response.command.endDate})`
                  : ''}
              </div>
            </div>
          )}

          {/* 2. FILTER_TRANSACTIONS table */}
          {response.command.intent === 'FILTER_TRANSACTIONS' && (
            response.results.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">
                No transactions matched that filter.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Description</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {response.results.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-3 py-2 text-slate-600">
                          {formatDate(tx.date)}
                        </td>
                        <td className="px-3 py-2 text-slate-900">
                          {tx.description || tx.merchant || '—'}
                        </td>
                        <td className="px-3 py-2">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                            {tx.category}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-slate-900">
                          {formatCurrency(tx.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      )}
    </section>
  );
}