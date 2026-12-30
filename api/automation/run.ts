import { runAutomation } from '../_lib/automation-core';

export default async function handler(req: any, res: any) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-automation-secret');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const secret = process.env.CRON_SECRET || process.env.AUTOMATION_CRON_SECRET || '';
  const auth = String(req.headers?.authorization || '');
  const headerSecret = String(req.headers?.['x-automation-secret'] || '');
  const querySecret = String(req.query?.secret || '');

  // Fail closed: a missing secret must never expose a privileged automation runner.
  if (!secret) {
    res.status(503).json({ ok: false, error: 'Automation runner belum dikonfigurasi secara aman.' });
    return;
  }
  {
    const ok = auth === `Bearer ${secret}` || headerSecret === secret || querySecret === secret;
    if (!ok) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
  }

  try {
    const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
    const dry = String(req.query?.dry_run ?? body?.dry_run ?? '') === '1' || String(req.query?.dry_run ?? body?.dry_run ?? '') === 'true';
    const force = String(req.query?.force ?? body?.force ?? '') === '1' || String(req.query?.force ?? body?.force ?? '') === 'true';
    process.env.AUTOMATION_DRY_RUN = dry ? '1' : '0';
    process.env.AUTOMATION_FORCE = force ? '1' : '0';
    const result = await runAutomation();
    res.status(200).json({ ok: true, ...(result || {}) });
  } catch (e: any) {
    console.error('[automation/run] error', e);
    res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
}
