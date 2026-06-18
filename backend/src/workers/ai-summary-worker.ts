import { Worker } from 'bullmq';
import { generateUserAiSummary } from '../services/aiSummary.js';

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
    console.error('[Worker AI] Failed to parse REDIS_URL:', err.message);
  }
}

export function startAiSummaryWorker() {
  console.log('[Worker AI] Starting AI Summary background worker...');
  const worker = new Worker(
    'ai-summary',
    async (job) => {
      const { userId } = job.data;
      if (!userId) {
        throw new Error('Missing userId in job data.');
      }
      console.log(`[Worker AI] Processing AI summary job ${job.id} for user ${userId}...`);
      await generateUserAiSummary(userId);
      console.log(`[Worker AI] Completed AI summary job ${job.id} for user ${userId}.`);
    },
    { connection: connectionOpts }
  );

  worker.on('failed', (job, err) => {
    console.error(`[Worker AI] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
