import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import commandRouter from './routes/command.js';
import authRoutes from './routes/auth.js';
import transactionRoutes from './routes/transactions.js';

const app = express();

app.use(cookieParser());

const allowedOrigins = [
  'http://localhost:5173',
  'https://personal-finance-hub-amber.vercel.app',
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow requests with no origin (curl, Postman, health checks)
      if (!origin) return callback(null, true);

      const isAllowed =
        allowedOrigins.includes(origin) ||
        /^https:\/\/personal-finance-.*\.vercel\.app$/.test(origin);

      if (isAllowed) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true, // Required for httpOnly cookies
  })
);

app.use(express.json());

// Health check endpoint
app.get('/api/v1/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Mount your route handlers
// app.use('/api/v1/auth', authRoutes);
// app.use('/api/v1/transactions', transactionRoutes);
app.use('/api/auth', authRoutes);

app.use('/api/transactions', transactionRoutes);

app.use('/api/command', commandRouter);

export default app;