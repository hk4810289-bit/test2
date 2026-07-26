import app from '../server';
import type { IncomingMessage, ServerResponse } from 'http';

/**
 * Vercel Serverless Function entry point.
 * All /api/* requests are routed here via vercel.json rewrites.
 */
export default function handler(req: IncomingMessage & { url?: string; headers: any; body?: any }, res: ServerResponse) {
  try {
    // Restore original URL so Express can route correctly.
    // Vercel may set x-forwarded-uri to the real path (e.g. /api/clients).
    if (req.headers) {
      const forwardedUri = req.headers['x-forwarded-uri'] as string | undefined;
      const matchedPath = req.headers['x-matched-path'] as string | undefined;

      if (forwardedUri && forwardedUri !== '/api/index' && !forwardedUri.startsWith('/api/index.ts')) {
        req.url = forwardedUri;
      } else if (matchedPath && matchedPath !== '/api/index' && !matchedPath.startsWith('/api/index.ts')) {
        req.url = matchedPath;
      }
    }
  } catch (err) {
    console.error('[api/index] Error normalizing URL:', err);
  }

  return (app as any)(req, res);
}
