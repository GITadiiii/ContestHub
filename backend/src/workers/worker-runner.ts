import { Queue } from 'bullmq';
import { startContestSyncWorker } from './contest-sync-worker.js';
import { startReminderWorker } from './reminder-worker.js';
import { startAiSummaryWorker } from './ai-summary-worker.js';
import { isRedisConnected } from '../utils/redis.js';

const connectionOpts = {
  host: '127.0.0.1',
  port: 6379
};

if (process.env.REDIS_URL) {
  try {
    const parsed = new URL(process.env.REDIS_URL);
    connectionOpts.host = parsed.hostname;
    connectionOpts.port = parseInt(parsed.port || '6379');
  } catch (err: any) {
    console.error('[Worker Runner] Failed to parse REDIS_URL:', err.message);
  }
}

async function runWorkers() {
  console.log('=== Starting ContestHub Background Workers ===');
  
  // Wait briefly for Redis connection status to resolve in redis.ts
  await new Promise(resolve => setTimeout(resolve, 1500));

  if (!isRedisConnected()) {
    console.error('Error: Redis is unavailable. Background workers cannot start.');
    console.error('All periodic and on-demand tasks will execute gracefully in-process inside the main API server.');
    process.exit(0);
  }

  // 1. Initialize BullMQ Repeatable Schedules
  console.log('[Worker Runner] Setting up periodic schedules in Redis...');
  try {
    const syncQueue = new Queue('contest-sync', { connection: connectionOpts });
    const reminderQueue = new Queue('reminder-dispatch', { connection: connectionOpts });

    // Clear old repeatable jobs to prevent duplicates
    const oldSyncRepeatable = await syncQueue.getRepeatableJobs();
    for (const job of oldSyncRepeatable) {
      await syncQueue.removeRepeatableByKey(job.key);
    }
    const oldRemindersRepeatable = await reminderQueue.getRepeatableJobs();
    for (const job of oldRemindersRepeatable) {
      await reminderQueue.removeRepeatableByKey(job.key);
    }

    // Schedule contest synchronization: every 30 minutes
    await syncQueue.add(
      'periodic-sync',
      {},
      {
        repeat: {
          every: 30 * 60 * 1000 // 30 minutes
        }
      }
    );
    console.log('[Worker Runner] Scheduled periodic contest sync: every 30 minutes.');

    // Schedule reminders checker: every 5 minutes
    await reminderQueue.add(
      'periodic-reminders',
      {},
      {
        repeat: {
          every: 5 * 60 * 1000 // 5 minutes
        }
      }
    );
    console.log('[Worker Runner] Scheduled periodic reminders checker: every 5 minutes.');

    // Close temporary schedule connections
    await syncQueue.close();
    await reminderQueue.close();

  } catch (scheduleErr: any) {
    console.error('[Worker Runner] Failed to configure repeatable schedules:', scheduleErr.message);
  }

  // 2. Start Workers
  const syncWorker = startContestSyncWorker();
  const reminderWorker = startReminderWorker();
  const aiWorker = startAiSummaryWorker();

  console.log('[Worker Runner] All background workers are active and listening.');

  // Handle Graceful Shutdown
  const shutdown = async () => {
    console.log('\n[Worker Runner] Shutting down background workers...');
    await syncWorker.close();
    await reminderWorker.close();
    await aiWorker.close();
    console.log('[Worker Runner] Workers closed successfully.');
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

runWorkers().catch(err => {
  console.error('[Worker Runner] Fatal error on start:', err);
  process.exit(1);
});
