import { Worker } from 'bullmq';
import { checkAndSendReminders } from '../services/reminder.js';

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
    console.error('[Worker Reminder] Failed to parse REDIS_URL:', err.message);
  }
}

export function startReminderWorker() {
  console.log('[Worker Reminder] Starting Reminder background worker...');
  const worker = new Worker(
    'reminder-dispatch',
    async (job) => {
      console.log(`[Worker Reminder] Processing job ${job.id}...`);
      await checkAndSendReminders();
      console.log(`[Worker Reminder] Completed job ${job.id}.`);
    },
    { connection: connectionOpts }
  );

  worker.on('failed', (job, err) => {
    console.error(`[Worker Reminder] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
