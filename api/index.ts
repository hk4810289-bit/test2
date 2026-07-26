import express from 'express';
import cors from 'cors';
import os from 'os';
import path from 'path';
import fs from 'fs';

// ─── Config ───────────────────────────────────────────────────────────────────

const SECRET_TOKEN = process.env.API_SECRET_TOKEN || 'MY_SECRET_TOKEN';
const DEFAULT_RATE = 122.50;

// ─── Types ────────────────────────────────────────────────────────────────────

interface ClientData {
  id: string; name: string; company?: string;
  spentUSD: number; spentBDT: number;
  remainingBalanceUSD: number; remainingBalanceBDT: number;
  usdToBdtRate: number;
  lastCampaignStatus: 'ACTIVE' | 'PAUSED' | 'LEARNING' | 'COMPLETED' | 'LOW_BUDGET' | 'NO_CAMPAIGN';
  totalImpressions: number; totalClicks: number; totalLeads: number;
  createdAt: string; updatedAt: string;
}

interface CampaignUpdateData {
  id: string; clientId: string; clientName: string;
  spentUSD: number; spentBDT: number;
  impressions: number; clicks: number; leads: number;
  campaignStatus: string; notes?: string; timestamp: string;
}

interface TopUpData {
  id: string; clientId: string; clientName: string;
  amountUSD: number; amountBDT: number; notes?: string; timestamp: string;
}

interface ApiLogData {
  id: string; timestamp: string; method: string; endpoint: string;
  status: number; authenticated: boolean;
  requestBody?: any; responseBody?: any; ip?: string; durationMs?: number;
}

// ─── Seed Data ────────────────────────────────────────────────────────────────

const seedClients: ClientData[] = [
  {
    id: 'client_1', name: 'Bengal E-Commerce Ltd', company: 'Bengal Retail Group',
    spentUSD: 1450, spentBDT: 177625, remainingBalanceUSD: 550, remainingBalanceBDT: 67375,
    usdToBdtRate: 122.5, lastCampaignStatus: 'ACTIVE',
    totalImpressions: 485000, totalClicks: 21400, totalLeads: 860,
    createdAt: new Date(Date.now() - 30 * 864e5).toISOString(), updatedAt: new Date().toISOString(),
  },
  {
    id: 'client_2', name: 'Shohoz Logistics', company: 'Shohoz Tech Bangladesh',
    spentUSD: 2800, spentBDT: 343000, remainingBalanceUSD: 120, remainingBalanceBDT: 14700,
    usdToBdtRate: 122.5, lastCampaignStatus: 'LOW_BUDGET',
    totalImpressions: 920000, totalClicks: 41200, totalLeads: 1450,
    createdAt: new Date(Date.now() - 25 * 864e5).toISOString(), updatedAt: new Date().toISOString(),
  },
  {
    id: 'client_3', name: 'Apex Footwear Marketing', company: 'Apex Bangladesh',
    spentUSD: 4100, spentBDT: 502250, remainingBalanceUSD: 1900, remainingBalanceBDT: 232750,
    usdToBdtRate: 122.5, lastCampaignStatus: 'LEARNING',
    totalImpressions: 1450000, totalClicks: 68900, totalLeads: 2310,
    createdAt: new Date(Date.now() - 40 * 864e5).toISOString(), updatedAt: new Date().toISOString(),
  },
  {
    id: 'client_4', name: 'Dhaka Culinary House', company: 'DCH Foods',
    spentUSD: 620, spentBDT: 75950, remainingBalanceUSD: 380, remainingBalanceBDT: 46550,
    usdToBdtRate: 122.5, lastCampaignStatus: 'PAUSED',
    totalImpressions: 180000, totalClicks: 8400, totalLeads: 290,
    createdAt: new Date(Date.now() - 15 * 864e5).toISOString(), updatedAt: new Date().toISOString(),
  },
];

// ─── In-Memory Store (Vercel serverless is stateless — data resets per cold start) ─

let clients: ClientData[] = JSON.parse(JSON.stringify(seedClients));
let campaignUpdates: CampaignUpdateData[] = [];
let topUps: TopUpData[] = [];
let apiLogs: ApiLogData[] = [];

// ─── Optional: persist to /tmp on Vercel ──────────────────────────────────────

function getStoreFile() {
  return path.join(os.tmpdir(), 'agency_store.json');
}

function tryLoadFromDisk() {
  try {
    const file = getStoreFile();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
      if (Array.isArray(parsed.clients)) clients = parsed.clients;
      if (Array.isArray(parsed.campaignUpdates)) campaignUpdates = parsed.campaignUpdates;
      if (Array.isArray(parsed.topUps)) topUps = parsed.topUps;
      if (Array.isArray(parsed.apiLogs)) apiLogs = parsed.apiLogs;
    }
  } catch { /* no-op — use in-memory seed data */ }
}

function tryWriteToDisk() {
  try {
    fs.writeFileSync(getStoreFile(), JSON.stringify({ clients, campaignUpdates, topUps, apiLogs: apiLogs.slice(0, 100) }));
  } catch { /* no-op */ }
}

tryLoadFromDisk();

// ─── Express App ──────────────────────────────────────────────────────────────

const app = express();
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use(express.json());

// Auth middleware
const requireAuth = (req: any, res: any, next: any) => {
  // Extract token from Authorization header (Bearer <token>) or ?token= query param
  const authHeader = req.headers.authorization || '';
  const headerToken = authHeader.replace(/^Bearer\s+/i, '').trim();
  const queryToken = req.query?.token || '';
  const receivedToken = headerToken || queryToken;

  console.log(`[auth] received token: "${receivedToken}" | expected: "${SECRET_TOKEN}"`);

  if (receivedToken === SECRET_TOKEN) {
    return next();
  }

  return res.status(401).json({
    success: false,
    error: 'Unauthorized',
    hint: `Send header: Authorization: Bearer ${SECRET_TOKEN}`,
    received: receivedToken ? `"${receivedToken}"` : '(none)',
  });
};

// ─── Routes ───────────────────────────────────────────────────────────────────

app.get(['/api', '/api/'], (_req: any, res: any) => {
  res.json({ status: 'ok', name: 'Agency AI Management API', version: '1.0.0', clientCount: clients.length });
});

app.get(['/api/health'], (_req: any, res: any) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), clientCount: clients.length });
});

app.get(['/api/clients'], (_req: any, res: any) => {
  const totalSpentUSD = clients.reduce((a, c) => a + c.spentUSD, 0);
  const totalSpentBDT = clients.reduce((a, c) => a + c.spentBDT, 0);
  const totalRemainingUSD = clients.reduce((a, c) => a + c.remainingBalanceUSD, 0);
  const totalRemainingBDT = clients.reduce((a, c) => a + c.remainingBalanceBDT, 0);
  const activeCampaigns = clients.filter(c => c.lastCampaignStatus === 'ACTIVE' || c.lastCampaignStatus === 'LEARNING').length;
  res.json({
    success: true,
    summary: {
      totalClients: clients.length,
      totalSpentUSD: Math.round(totalSpentUSD * 100) / 100,
      totalSpentBDT: Math.round(totalSpentBDT * 100) / 100,
      totalRemainingBalanceUSD: Math.round(totalRemainingUSD * 100) / 100,
      totalRemainingBalanceBDT: Math.round(totalRemainingBDT * 100) / 100,
      activeCampaigns,
    },
    clients,
  });
});

app.post(['/api/clients'], requireAuth, (req: any, res: any) => {
  const { name, company, initialBalanceUSD, usdToBdtRate } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ success: false, error: 'name is required' });
  const rate = Number(usdToBdtRate) > 0 ? Number(usdToBdtRate) : DEFAULT_RATE;
  const usd = Number(initialBalanceUSD) >= 0 ? Number(initialBalanceUSD) : 500;
  const newClient: ClientData = {
    id: 'client_' + Date.now(), name: String(name).trim(),
    company: company ? String(company).trim() : undefined,
    spentUSD: 0, spentBDT: 0,
    remainingBalanceUSD: usd, remainingBalanceBDT: Math.round(usd * rate * 100) / 100,
    usdToBdtRate: rate, lastCampaignStatus: 'NO_CAMPAIGN',
    totalImpressions: 0, totalClicks: 0, totalLeads: 0,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  clients.unshift(newClient);
  tryWriteToDisk();
  return res.status(201).json({ success: true, message: `Client '${newClient.name}' added.`, client: newClient });
});

app.post(['/api/updates'], requireAuth, (req: any, res: any) => {
  const { clientId, clientName, spentUSD, impressions, clicks, leads, campaignStatus, notes } = req.body || {};
  let client = clients.find(c => c.id === clientId);
  if (!client && clientName) client = clients.find(c => c.name.toLowerCase() === String(clientName).toLowerCase().trim());
  if (!client) return res.status(404).json({ success: false, error: 'Client not found' });
  const spent = Number(spentUSD) || 0;
  const rate = client.usdToBdtRate || DEFAULT_RATE;
  const spentBDT = Math.round(spent * rate * 100) / 100;
  const validStatuses = ['ACTIVE','PAUSED','LEARNING','COMPLETED','LOW_BUDGET','NO_CAMPAIGN'];
  let status = client.lastCampaignStatus;
  if (campaignStatus && validStatuses.includes(String(campaignStatus).toUpperCase())) status = String(campaignStatus).toUpperCase() as any;
  client.spentUSD = Math.round((client.spentUSD + spent) * 100) / 100;
  client.spentBDT = Math.round((client.spentBDT + spentBDT) * 100) / 100;
  client.remainingBalanceUSD = Math.round((client.remainingBalanceUSD - spent) * 100) / 100;
  client.remainingBalanceBDT = Math.round((client.remainingBalanceBDT - spentBDT) * 100) / 100;
  if (client.remainingBalanceUSD < 50 && status === 'ACTIVE') status = 'LOW_BUDGET';
  client.lastCampaignStatus = status;
  client.totalImpressions += Number(impressions) || 0;
  client.totalClicks += Number(clicks) || 0;
  client.totalLeads += Number(leads) || 0;
  client.updatedAt = new Date().toISOString();
  const record: CampaignUpdateData = {
    id: 'upd_' + Date.now(), clientId: client.id, clientName: client.name,
    spentUSD: spent, spentBDT, impressions: Number(impressions)||0,
    clicks: Number(clicks)||0, leads: Number(leads)||0,
    campaignStatus: status, notes: notes ? String(notes) : undefined,
    timestamp: new Date().toISOString(),
  };
  campaignUpdates.unshift(record);
  tryWriteToDisk();
  return res.json({ success: true, message: `Update logged for ${client.name}.`, client, updateRecord: record });
});

app.post(['/api/topups'], requireAuth, (req: any, res: any) => {
  const { clientId, clientName, amountUSD, notes } = req.body || {};
  let client = clients.find(c => c.id === clientId);
  if (!client && clientName) client = clients.find(c => c.name.toLowerCase() === String(clientName).toLowerCase().trim());
  if (!client) return res.status(404).json({ success: false, error: 'Client not found' });
  const amount = Number(amountUSD);
  if (!amount || amount <= 0) return res.status(400).json({ success: false, error: 'amountUSD must be positive' });
  const rate = client.usdToBdtRate || DEFAULT_RATE;
  const amountBDT = Math.round(amount * rate * 100) / 100;
  client.remainingBalanceUSD = Math.round((client.remainingBalanceUSD + amount) * 100) / 100;
  client.remainingBalanceBDT = Math.round((client.remainingBalanceBDT + amountBDT) * 100) / 100;
  if (client.lastCampaignStatus === 'LOW_BUDGET' && client.remainingBalanceUSD >= 50) client.lastCampaignStatus = 'ACTIVE';
  client.updatedAt = new Date().toISOString();
  const record: TopUpData = {
    id: 'top_' + Date.now(), clientId: client.id, clientName: client.name,
    amountUSD: amount, amountBDT, notes: notes ? String(notes) : undefined,
    timestamp: new Date().toISOString(),
  };
  topUps.unshift(record);
  tryWriteToDisk();
  return res.json({ success: true, message: `Top-up $${amount} applied to ${client.name}.`, client, topupRecord: record });
});

app.get(['/api/logs'], (_req: any, res: any) => {
  res.json({ success: true, totalLogs: apiLogs.length, logs: apiLogs });
});

app.delete(['/api/logs'], (_req: any, res: any) => {
  apiLogs = [];
  tryWriteToDisk();
  res.json({ success: true, message: 'Logs cleared.' });
});

app.post(['/api/reset'], requireAuth, (_req: any, res: any) => {
  clients = JSON.parse(JSON.stringify(seedClients));
  campaignUpdates = []; topUps = [];
  tryWriteToDisk();
  res.json({ success: true, message: 'Reset to seed data.' });
});

app.get(['/api/openapi.json'], (req: any, res: any) => {
  // Force HTTPS — Vercel always serves over HTTPS; req.protocol may wrongly return 'http'
  const host = req.get('host') || 'test2-five-delta-99.vercel.app';
  const serverUrl = process.env.APP_URL || `https://${host}`;

  res.json({
    openapi: '3.1.0',
    info: {
      title: 'Agency AI Management API',
      description: `REST API for managing agency clients, logging ad campaign spend in USD & BDT, and tracking balance top-ups. Use Bearer token: ${SECRET_TOKEN}`,
      version: '1.0.0',
    },
    servers: [{ url: serverUrl, description: 'Vercel Production' }],
    paths: {
      '/api/clients': {
        get: {
          operationId: 'getClients',
          summary: 'Get all clients with metrics',
          description: 'Returns all agency clients with total spent (USD & BDT), remaining balances, and campaign statuses.',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': {
              description: 'List of clients with summary',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      success: { type: 'boolean' },
                      summary: {
                        type: 'object',
                        properties: {
                          totalClients: { type: 'integer' },
                          totalSpentUSD: { type: 'number' },
                          totalSpentBDT: { type: 'number' },
                          totalRemainingBalanceUSD: { type: 'number' },
                          totalRemainingBalanceBDT: { type: 'number' },
                          activeCampaigns: { type: 'integer' },
                        },
                      },
                      clients: { type: 'array', items: { '$ref': '#/components/schemas/Client' } },
                    },
                  },
                },
              },
            },
          },
        },
        post: {
          operationId: 'addClient',
          summary: 'Add a new client',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name'],
                  properties: {
                    name: { type: 'string', example: 'Bengal Retail Ltd' },
                    company: { type: 'string', example: 'Bengal Group' },
                    initialBalanceUSD: { type: 'number', example: 500 },
                    usdToBdtRate: { type: 'number', example: 122.5 },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Client created' },
            '401': { description: 'Unauthorized' },
          },
        },
      },
      '/api/updates': {
        post: {
          operationId: 'logCampaignUpdate',
          summary: 'Log daily campaign spend & metrics',
          description: 'Deducts spentUSD from client balance and logs impressions, clicks, leads.',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['spentUSD'],
                  properties: {
                    clientId: { type: 'string', example: 'client_1' },
                    clientName: { type: 'string', example: 'Bengal E-Commerce Ltd' },
                    spentUSD: { type: 'number', example: 75.5 },
                    impressions: { type: 'integer', example: 25000 },
                    clicks: { type: 'integer', example: 1200 },
                    leads: { type: 'integer', example: 45 },
                    campaignStatus: {
                      type: 'string',
                      enum: ['ACTIVE', 'PAUSED', 'LEARNING', 'COMPLETED', 'LOW_BUDGET', 'NO_CAMPAIGN'],
                    },
                    notes: { type: 'string', example: 'Meta Retargeting Campaign' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Update logged successfully' },
            '404': { description: 'Client not found' },
            '401': { description: 'Unauthorized' },
          },
        },
      },
      '/api/topups': {
        post: {
          operationId: 'topupClientBalance',
          summary: 'Top-up a client balance',
          description: 'Adds USD to client remaining balance (auto-converts to BDT).',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['amountUSD'],
                  properties: {
                    clientId: { type: 'string', example: 'client_1' },
                    clientName: { type: 'string', example: 'Bengal E-Commerce Ltd' },
                    amountUSD: { type: 'number', example: 500 },
                    notes: { type: 'string', example: 'Bank Transfer #4819' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Top-up applied' },
            '401': { description: 'Unauthorized' },
          },
        },
      },
      '/api/logs': {
        get: {
          operationId: 'getApiLogs',
          summary: 'Get API activity logs',
          responses: { '200': { description: 'List of recent API calls' } },
        },
        delete: {
          operationId: 'clearApiLogs',
          summary: 'Clear all API logs',
          responses: { '200': { description: 'Logs cleared' } },
        },
      },
      '/api/reset': {
        post: {
          operationId: 'resetData',
          summary: 'Reset all data to seed values',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Data reset' } },
        },
      },
      '/api/health': {
        get: {
          operationId: 'healthCheck',
          summary: 'API health check',
          responses: { '200': { description: 'OK' } },
        },
      },
    },
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'API_TOKEN',
          description: `Use token: ${SECRET_TOKEN}`,
        },
      },
      schemas: {
        Client: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            company: { type: 'string' },
            spentUSD: { type: 'number' },
            spentBDT: { type: 'number' },
            remainingBalanceUSD: { type: 'number' },
            remainingBalanceBDT: { type: 'number' },
            usdToBdtRate: { type: 'number' },
            lastCampaignStatus: { type: 'string' },
            totalImpressions: { type: 'integer' },
            totalClicks: { type: 'integer' },
            totalLeads: { type: 'integer' },
            createdAt: { type: 'string' },
            updatedAt: { type: 'string' },
          },
        },
      },
    },
  });
});

// 404 for unmatched /api routes
app.use((req: any, res: any) => {
  res.status(404).json({ success: false, error: 'Not Found', path: req.path });
});

// Global error handler
app.use((err: any, _req: any, res: any, _next: any) => {
  console.error('[api] Error:', err);
  res.status(500).json({ success: false, error: 'Internal Server Error', message: err?.message });
});

// ─── Vercel Serverless Export ─────────────────────────────────────────────────

export default app;
