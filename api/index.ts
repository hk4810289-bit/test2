import appModule from '../server';

export default function handler(req: any, res: any) {
  try {
    if (req.headers) {
      const forwardedUri = req.headers['x-forwarded-uri'] || req.headers['x-original-url'];
      if (forwardedUri && typeof forwardedUri === 'string' && !forwardedUri.startsWith('/api/index')) {
        req.url = forwardedUri;
      } else if (req.url && (req.url === '/api' || req.url === '/api/' || req.url.startsWith('/api/index'))) {
        const matchedPath = req.headers['x-matched-path'];
        if (matchedPath && typeof matchedPath === 'string' && matchedPath !== '/api' && !matchedPath.startsWith('/api/index')) {
          req.url = matchedPath;
        }
      }
    }
  } catch (err) {
    console.error('Error normalizing Vercel req.url:', err);
  }

  const expressApp = typeof appModule === 'function' 
    ? appModule 
    : (appModule as any)?.default || (appModule as any)?.app;

  if (typeof expressApp !== 'function') {
    console.error('Failed to resolve Express app function from server module');
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to initialize Express application handler on Vercel.',
    });
  }

  return expressApp(req, res);
}


