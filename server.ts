import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleChatRequest, type ChatRequestBody } from './server/chatHandler.ts';
import {
  getPublicPayConfig,
  handleInitializePayment,
  handleVerifyPayment,
  type InitializePaymentInput,
} from './server/payHandler.ts';
import {
  getPublicNotifyConfig,
  handleSendAdminNotification,
  type NotifyEmailInput,
} from './server/notifyHandler.ts';
import {
  getPublicPushConfig,
  handlePushRequest,
  type PushRequestBody,
} from './server/pushHandler.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(), geolocation=(self)');
    next();
  });
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ChatOAU' });
  });

  app.post('/api/chat', async (req, res) => {
    const clientKey = req.ip || 'local';
    const result = await handleChatRequest((req.body ?? {}) as ChatRequestBody, clientKey);
    res.status(result.status).json(result.body);
  });

  app.get('/api/pay', async (req, res) => {
    const ref = typeof req.query.reference === 'string' ? req.query.reference : '';
    if (ref) {
      const result = await handleVerifyPayment(ref);
      res.status(result.status).json(result.body);
      return;
    }
    res.status(200).json(getPublicPayConfig());
  });

  app.post('/api/pay', async (req, res) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const clientKey = req.ip || 'local';
    const result = await handleInitializePayment(
      (req.body ?? {}) as InitializePaymentInput,
      origin,
      clientKey,
    );
    res.status(result.status).json(result.body);
  });

  app.get('/api/notify', (_req, res) => {
    res.status(200).json(getPublicNotifyConfig());
  });

  app.post('/api/notify', async (req, res) => {
    const clientKey = req.ip || 'local';
    const result = await handleSendAdminNotification(
      (req.body ?? {}) as NotifyEmailInput,
      clientKey,
    );
    res.status(result.status).json(result.body);
  });

  app.get('/api/push', (_req, res) => {
    res.status(200).json(getPublicPushConfig());
  });

  app.post('/api/push', async (req, res) => {
    const clientKey = req.ip || 'local';
    const authHeader =
      typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
    const result = await handlePushRequest(
      (req.body ?? {}) as PushRequestBody,
      authHeader,
      clientKey,
    );
    res.status(result.status).json(result.body);
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    if (process.env.DISABLE_HMR === undefined) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`ChatOAU server running on http://0.0.0.0:${port}`);
  });
}

startServer();
