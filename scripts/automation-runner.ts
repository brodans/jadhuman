import { runAutomation } from '../api/_lib/automation-core';

runAutomation().catch((e) => {
  console.error('[automation] FATAL', e?.stack || e?.message || e);
  process.exit(1);
});
