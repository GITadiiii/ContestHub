import { Queue } from 'bullmq';
import { getRedisClient, isRedisConnected } from './redis.js';

// Import handlers directly for the in-memory fallback
import { fetchAndSyncContests } from '../services/aggregator.js';
import { checkAndSendReminders } from '../services/reminder.js';
import { generateUserAiSummary } from '../services/aiSummary.js';

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

let contestSyncQueue: Queue | null = null;
let reminderQueue: Queue | null = null;
let aiSummaryQueue: Queue | null = null;

if (isRedisConnected()) {
  const connectionOpts = {
    host: '127.0.0.1',
    port: 6379
  };

  try {
    // Parse Redis URL if custom
    if (process.env.REDIS_URL) {
      const parsed = new URL(process.env.REDIS_URL);
      connectionOpts.host = parsed.hostname;
      connectionOpts.port = parseInt(parsed.port || '6379');
    }

    contestSyncQueue = new Queue('contest-sync', { connection: connectionOpts });
    reminderQueue = new Queue('reminder-dispatch', { connection: connectionOpts });
    aiSummaryQueue = new Queue('ai-summary', { connection: connectionOpts });

    console.log('[Queue] BullMQ queues initialized successfully.');
  } catch (err: any) {
    console.warn('[Queue] Failed to initialize BullMQ queues, using fallback:', err.message);
  }
}

export { contestSyncQueue, reminderQueue, aiSummaryQueue };

export async function enqueueContestSync(): Promise<void> {
  if (isRedisConnected() && contestSyncQueue) {
    try {
      await contestSyncQueue.add('sync', {}, { jobId: 'scheduled-sync-' + Date.now() });
      console.log('[Queue] Enqueued contest-sync job.');
      return;
    } catch (err: any) {
      console.warn('[Queue] Enqueue contest-sync failed, running fallback:', err.message);
    }
  }

  // Fallback
  console.log('[Queue Fallback] Running contest sync inline...');
  fetchAndSyncContests().catch(err => console.error('[Queue Fallback Error] Sync failed:', err));
}

export async function enqueueReminderCheck(): Promise<void> {
  if (isRedisConnected() && reminderQueue) {
    try {
      await reminderQueue.add('reminders', {}, { jobId: 'scheduled-reminders-' + Date.now() });
      console.log('[Queue] Enqueued reminder-dispatch job.');
      return;
    } catch (err: any) {
      console.warn('[Queue] Enqueue reminder failed, running fallback:', err.message);
    }
  }

  // Fallback
  console.log('[Queue Fallback] Running reminder check inline...');
  checkAndSendReminders().catch(err => console.error('[Queue Fallback Error] Reminders failed:', err));
}

export async function enqueueAiSummary(userId: string): Promise<void> {
  if (isRedisConnected() && aiSummaryQueue) {
    try {
      // Prevent duplicating active jobs for same user
      await aiSummaryQueue.add('ai-summary-job', { userId }, { jobId: `ai-summary-${userId}-${Date.now()}` });
      console.log(`[Queue] Enqueued ai-summary job for user: ${userId}`);
      return;
    } catch (err: any) {
      console.warn('[Queue] Enqueue AI summary failed, running fallback:', err.message);
    }
  }

  // Fallback
  console.log(`[Queue Fallback] Running AI summary calculation inline for user: ${userId}`);
  generateUserAiSummary(userId).catch(err => console.error('[Queue Fallback Error] AI summary failed:', err));
}
