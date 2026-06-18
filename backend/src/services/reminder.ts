import { run, all } from '../db.js';
import webpush from 'web-push';
import nodemailer from 'nodemailer';
import crypto from 'crypto';

// Setup VAPID keys for Web Push. Generate on-the-fly if not in env.
let vapidPublicKey = process.env.VAPID_PUBLIC_KEY || '';
let vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';

if (!vapidPublicKey || !vapidPrivateKey) {
  console.log('No VAPID keys found in environment. Generating transient keys for local development...');
  const keys = webpush.generateVAPIDKeys();
  vapidPublicKey = keys.publicKey;
  vapidPrivateKey = keys.privateKey;
}

webpush.setVapidDetails(
  'mailto:support@contesthub.dev',
  vapidPublicKey,
  vapidPrivateKey
);

export function getVapidPublicKey() {
  return vapidPublicKey;
}

// Mail transporter (Mock-configured by default to run without credentials)
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.ethereal.email',
  port: parseInt(process.env.SMTP_PORT || '587'),
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || ''
  }
});

interface ContestRow {
  id: string;
  name: string;
  platform: string;
  start_time: string;
}

interface UserPreference {
  user_id: string;
  email: string;
  minutes_before: number;
  channel_browser: number;
  channel_email: number;
  channel_in_app: number;
}

interface PushSubscriptionRow {
  user_id: string;
  subscription_json: string;
}

export async function checkAndSendReminders() {
  console.log('Checking for upcoming contests to trigger reminders...');
  const now = new Date();
  
  // Fetch contests starting in the next 25 hours
  const upcomingContests = await all<ContestRow>(
    `SELECT id, name, platform, start_time FROM contests 
     WHERE start_time > ? AND start_time < ?`,
    [now.toISOString(), new Date(now.getTime() + 25 * 60 * 60 * 1000).toISOString()]
  );

  if (upcomingContests.length === 0) {
    console.log('No contests in the next 25 hours.');
    return;
  }

  for (const contest of upcomingContests) {
    const startTime = new Date(contest.start_time);
    const diffMs = startTime.getTime() - now.getTime();
    const diffMins = Math.round(diffMs / (60 * 1000));

    // Define target reminder intervals
    const targetIntervals = [1440, 60, 15, 5]; // 24h, 1h, 15m, 5m
    
    // Find if the contest matches any target interval (within a window of +/- 3 minutes to avoid cron misalignment)
    const matchedInterval = targetIntervals.find(interval => Math.abs(diffMins - interval) <= 3);

    if (!matchedInterval) continue;

    console.log(`Contest "${contest.name}" starts in ~${diffMins} minutes. Matching interval: ${matchedInterval} mins.`);

    // Fetch users who have notifications enabled for this interval
    const usersToRemind = await all<UserPreference>(
      `SELECT rp.user_id, u.email, rp.minutes_before, rp.channel_browser, rp.channel_email, rp.channel_in_app
       FROM reminder_preferences rp
       JOIN users u ON rp.user_id = u.id
       WHERE rp.minutes_before = ?`,
      [matchedInterval]
    );

    for (const user of usersToRemind) {
      // Check if we have already sent this reminder to prevent duplication
      const reminderKey = `reminder-${user.user_id}-${contest.id}-${matchedInterval}`;
      const alreadySent = await all(
        `SELECT id FROM notifications WHERE user_id = ? AND title LIKE ?`,
        [user.user_id, `%starts in %`]
      );
      
      // Look deeper: check if notification text matches this contest
      const hasSent = alreadySent.some((n: any) => n.title.includes(contest.name) && n.title.includes(matchedInterval === 1440 ? '24 hours' : `${matchedInterval} minute`));
      if (hasSent) continue;

      const title = `🚀 Upcoming Contest: ${contest.platform}`;
      const timeStr = matchedInterval === 1440 ? '24 hours' : matchedInterval === 60 ? '1 hour' : `${matchedInterval} minutes`;
      const message = `${contest.name} starts in ${timeStr}. Get ready!`;

      // 1. In-App Notification
      if (user.channel_in_app) {
        await run(
          `INSERT INTO notifications (id, user_id, title, message, read) VALUES (?, ?, ?, ?, 0)`,
          [crypto.randomUUID(), user.user_id, title, message]
        );
        console.log(`Saved In-App notification for user ${user.email}`);
      }

      // 2. Email Notification
      if (user.channel_email && user.email) {
        try {
          if (process.env.SMTP_USER) {
            await transporter.sendMail({
              from: '"ContestHub" <noreply@contesthub.dev>',
              to: user.email,
              subject: `${contest.platform} Contest Alert!`,
              text: message,
              html: `<div style="font-family: sans-serif; background: #0f172a; color: #f1f5f9; padding: 20px; border-radius: 8px;">
                <h2 style="color: #6366f1;">ContestHub Reminder</h2>
                <p>${message}</p>
                <a href="https://contesthub.dev" style="background: #4f46e5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; display: inline-block; margin-top: 10px;">View Dashboard</a>
              </div>`
            });
            console.log(`Sent email reminder to ${user.email}`);
          } else {
            console.log(`[Email Mock] To: ${user.email} | Content: ${message}`);
          }
        } catch (mailErr: any) {
          console.error(`Failed to send email to ${user.email}:`, mailErr.message);
        }
      }

      // 3. Browser Push Notification
      if (user.channel_browser) {
        const subscriptions = await all<PushSubscriptionRow>(
          `SELECT subscription_json FROM push_subscriptions WHERE user_id = ?`,
          [user.user_id]
        );

        for (const sub of subscriptions) {
          try {
            const parsedSub = JSON.parse(sub.subscription_json);
            await webpush.sendNotification(
              parsedSub,
              JSON.stringify({ title, body: message, contestId: contest.id })
            );
            console.log(`Sent push notification to subscriber of user ${user.user_id}`);
          } catch (pushErr: any) {
            console.warn(`Failed to send push notification, removing stale subscription:`, pushErr.message);
            await run(`DELETE FROM push_subscriptions WHERE user_id = ? AND subscription_json = ?`, [user.user_id, sub.subscription_json]);
          }
        }
      }
    }
  }
}
