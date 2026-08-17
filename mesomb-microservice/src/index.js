import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import paymentsRouter from './routes/payments.js';
import webhooksRouter from './routes/webhooks.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Step 7: FIX CORS (MICROSERVICE)
app.use(cors({
  origin: [
    "https://eatalyft.cm",
    "http://localhost:3000",
    "http://localhost:5000"
  ]
}));

// Capture the raw request body — required for MeSomb webhook signature
// verification (HMAC is computed over the exact bytes received).
app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf; } }));

// Step 4: VALIDATE KEY IN MICROSERVICE
const validateServiceKey = (req, res, next) => {
  const serviceKey = req.headers["x-service-key"];
  const expectedKey = process.env.MESOMB_SERVICE_KEY;

  if (!expectedKey || serviceKey !== expectedKey) {
    console.error(`[Auth] Forbidden: Invalid service key from ${req.ip}`);
    return res.status(403).json({ error: "Forbidden: Invalid service key" });
  }
  next();
};

// Health check
app.get('/', (req, res) => {
  res.json({
    service: "EataLyft Payment Microservice",
    status: "running",
    version: "1.0.0"
  });
});

// Step 7: ADD HEALTH CHECK
app.get('/api/health', (req, res) => {
  res.json({
    status: "ok",
    mesomb: "connected",
    timestamp: new Date().toISOString()
  });
});

// routes
app.use('/api/payments', validateServiceKey, paymentsRouter);
app.use('/webhooks', webhooksRouter);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 MeSomb Microservice running on port ${PORT}`);
});
