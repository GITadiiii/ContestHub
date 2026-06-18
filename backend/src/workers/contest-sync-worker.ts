import { Worker } from 'bullmq';
import { fetchAndSyncContests } from '../services/aggregator.js';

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
    console.error('[Worker Sync] Failed to parse REDIS_URL:', err.message);
  }
}

export function startContestSyncWorker() {
  console.log('[Worker Sync] Starting Contest Sync background worker...');
  const worker = new Worker(
    'contest-sync',
    async (job) => {
      console.log(`[Worker Sync] Processing job ${job.id}...`);
      const result = await fetchAndSyncContests();
      console.log(`[Worker Sync] Completed job ${job.id}. Sync result:`, result);
      return result;
    },
    { connection: connectionOpts }
  );

  worker.on('failed', (job, err) => {
    console.error(`[Worker Sync] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
