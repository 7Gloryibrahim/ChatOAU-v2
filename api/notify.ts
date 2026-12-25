import {
  getPublicNotifyConfig,
  handleSendAdminNotification,
  type NotifyEmailInput,
} from '../server/notifyHandler.ts';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'OPTIONS') {
    res.status(204).json({});
    return;
  }

  if (req.method === 'GET') {
    res.status(200).json(getPublicNotifyConfig());
    return;
  }

  if (req.method === 'POST') {
    let parsedBody: NotifyEmailInput = {};
    if (typeof req.body === 'string') {
      try {
        parsedBody = JSON.parse(req.body) as NotifyEmailInput;
      } catch {
        res.status(400).json({ ok: false, error: 'Invalid JSON request body.' });
        return;
      }
    } else if (req.body && typeof req.body === 'object') {
      parsedBody = req.body as NotifyEmailInput;
    }

    const forwarded = req.headers?.['x-forwarded-for'];
    const rawIp = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const clientKey = rawIp?.split(',')[0]?.trim() || 'vercel';
    const result = await handleSendAdminNotification(parsedBody, clientKey);
    res.status(result.status).json(result.body);
    return;
  }

  res.status(405).json({ ok: false, error: 'Method not allowed.' });
}
