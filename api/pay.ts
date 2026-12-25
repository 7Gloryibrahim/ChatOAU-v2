import {
  getPublicPayConfig,
  handleInitializePayment,
  handleVerifyPayment,
  type InitializePaymentInput,
} from '../server/payHandler.ts';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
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
    const rawRef = req.query?.reference;
    const reference = Array.isArray(rawRef) ? rawRef[0] : rawRef;
    if (reference) {
      const result = await handleVerifyPayment(reference);
      res.status(result.status).json(result.body);
      return;
    }
    res.status(200).json(getPublicPayConfig());
    return;
  }

  if (req.method === 'POST') {
    let parsedBody: InitializePaymentInput = {};
    if (typeof req.body === 'string') {
      try {
        parsedBody = JSON.parse(req.body) as InitializePaymentInput;
      } catch {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
    } else if (req.body && typeof req.body === 'object') {
      parsedBody = req.body as InitializePaymentInput;
    }

    const originHeader = req.headers?.origin;
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
    const forwarded = req.headers?.['x-forwarded-for'];
    const rawIp = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const clientKey = rawIp?.split(',')[0]?.trim() || 'vercel';
    const result = await handleInitializePayment(parsedBody, origin, clientKey);
    res.status(result.status).json(result.body);
    return;
  }

  res.status(405).json({ error: 'Method not allowed.' });
}
