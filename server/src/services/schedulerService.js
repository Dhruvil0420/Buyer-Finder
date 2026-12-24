import { processDueCampaigns } from './campaignService.js';

let intervalHandle = null;
let running = false;

export function startCampaignScheduler({ intervalMs = 60000 } = {}) {
  if (intervalHandle) return intervalHandle;

  intervalHandle = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const outcomes = await processDueCampaigns();
      if (outcomes.length > 0) {
        console.log(`[scheduler] Processed ${outcomes.length} due campaign(s):`, outcomes);
      }
    } catch (error) {
      console.error('[scheduler] Error checking due campaigns:', error.message);
    } finally {
      running = false;
    }
  }, intervalMs);

  if (typeof intervalHandle.unref === 'function') {
    intervalHandle.unref();
  }

  console.log(`Campaign scheduler started (polling every ${Math.round(intervalMs / 1000)}s)`);
  return intervalHandle;
}

export function stopCampaignScheduler() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
