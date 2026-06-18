import { run, all } from '../db.js';
import crypto from 'crypto';

interface RawContest {
  name: string;
  platform: string;
  division?: string;
  start_time: string;
  duration_minutes: number;
  registration_url: string;
  external_id: string;
}

// Generate realistic mock contest data for offline fallback
function generateMockContests(): RawContest[] {
  const mockContests: RawContest[] = [];
  const now = new Date();

  // Create contests distributed over the next 14 days based on day of week
  for (let i = 0; i <= 14; i++) {
    const date = new Date(now);
    date.setDate(now.getDate() + i);
    const dayOfWeek = date.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday

    // 1. Sunday Contests: LeetCode Weekly, Codeforces (sometimes)
    if (dayOfWeek === 0) {
      // LeetCode Weekly: 8:00 AM IST
      const lcStart = new Date(date);
      lcStart.setHours(8, 0, 0, 0);
      const lcNum = 350 + i;
      mockContests.push({
        name: `LeetCode Weekly Contest ${lcNum}`,
        platform: 'LeetCode',
        division: 'Weekly Contest',
        start_time: lcStart.toISOString(),
        duration_minutes: 90,
        registration_url: 'https://leetcode.com/contest',
        external_id: `mock-leetcode-weekly-${i}`
      });

      // Codeforces Div. 3 on Sunday: 8:05 PM IST
      if (i % 2 === 0) {
        const cfStart = new Date(date);
        cfStart.setHours(20, 5, 0, 0);
        const roundNum = 900 + i * 3;
        mockContests.push({
          name: `Codeforces Round #${roundNum} (Div. 3)`,
          platform: 'Codeforces',
          division: 'Div. 3',
          start_time: cfStart.toISOString(),
          duration_minutes: 135,
          registration_url: 'https://codeforces.com/contests',
          external_id: `mock-codeforces-sunday-${i}`
        });
      }
    }

    // 2. Saturday Contests: AtCoder Beginner, LeetCode Biweekly
    if (dayOfWeek === 6) {
      // AtCoder Beginner: 6:30 PM IST
      const acStart = new Date(date);
      acStart.setHours(18, 30, 0, 0);
      const acNum = 320 + i;
      mockContests.push({
        name: `AtCoder Beginner Contest ${acNum}`,
        platform: 'AtCoder',
        division: 'ABC (Beginner)',
        start_time: acStart.toISOString(),
        duration_minutes: 100,
        registration_url: 'https://atcoder.jp/contests',
        external_id: `mock-atcoder-saturday-${i}`
      });

      // LeetCode Biweekly: 8:00 PM IST
      const lcBiStart = new Date(date);
      lcBiStart.setHours(20, 0, 0, 0);
      const lcBiNum = 110 + i;
      mockContests.push({
        name: `LeetCode Biweekly Contest ${lcBiNum}`,
        platform: 'LeetCode',
        division: 'Biweekly Contest',
        start_time: lcBiStart.toISOString(),
        duration_minutes: 90,
        registration_url: 'https://leetcode.com/contest',
        external_id: `mock-leetcode-biweekly-${i}`
      });
    }

    // 3. Wednesday Contests: CodeChef Starters
    if (dayOfWeek === 3) {
      // CodeChef Starters: 8:00 PM IST
      const ccStart = new Date(date);
      ccStart.setHours(20, 0, 0, 0);
      const ccNum = 120 + i;
      mockContests.push({
        name: `CodeChef Starters ${ccNum} (Div. 2)`,
        platform: 'CodeChef',
        division: 'Starters (Div. 2)',
        start_time: ccStart.toISOString(),
        duration_minutes: 180,
        registration_url: 'https://www.codechef.com/contests',
        external_id: `mock-codechef-wednesday-${i}`
      });
    }

    // 4. Weekdays (Tuesday / Thursday): Codeforces Rounds
    if (dayOfWeek === 2 || dayOfWeek === 4) {
      // Codeforces Div. 2: 8:05 PM IST
      const cfStart = new Date(date);
      cfStart.setHours(20, 5, 0, 0);
      const roundNum = 900 + i * 3;
      mockContests.push({
        name: `Codeforces Round #${roundNum} (Div. 2)`,
        platform: 'Codeforces',
        division: 'Div. 2',
        start_time: cfStart.toISOString(),
        duration_minutes: 135,
        registration_url: 'https://codeforces.com/contests',
        external_id: `mock-codeforces-weekday-${i}`
      });
    }

    // 5. Fridays / Mondays: HackerRank / HackerEarth Clashes
    if (dayOfWeek === 1 || dayOfWeek === 5) {
      const hrStart = new Date(date);
      hrStart.setHours(20, 0, 0, 0);
      const platformName = dayOfWeek === 1 ? 'HackerRank' : 'HackerEarth';
      mockContests.push({
        name: `${platformName} Monthly Easy Clash`,
        platform: platformName,
        division: 'Open',
        start_time: hrStart.toISOString(),
        duration_minutes: 180,
        registration_url: platformName === 'HackerRank' ? 'https://www.hackerrank.com' : 'https://www.hackerearth.com',
        external_id: `mock-hrhe-weekday-${i}`
      });
    }
  }

  return mockContests;
}

export async function fetchAndSyncContests(): Promise<{ count: number; source: string }> {
  console.log('Starting contest aggregation sync...');
  let contestsToSave: RawContest[] = [];
  let source = 'API';

  try {
    // Attempt Codeforces API
    const cfResponse = await fetch('https://codeforces.com/api/contest.list');
    if (cfResponse.ok) {
      const cfData = await cfResponse.json() as any;
      if (cfData.status === 'OK') {
        const cfContests = cfData.result
          .filter((c: any) => c.phase === 'BEFORE')
          .map((c: any) => {
            const start = new Date(c.startTimeSeconds * 1000);
            return {
              name: c.name,
              platform: 'Codeforces',
              division: c.name.includes('Div. 1') ? 'Div. 1' : c.name.includes('Div. 2') ? 'Div. 2' : c.name.includes('Div. 3') ? 'Div. 3' : 'Div. 4',
              start_time: start.toISOString(),
              duration_minutes: Math.round(c.durationSeconds / 60),
              registration_url: `https://codeforces.com/contest/${c.id}`,
              external_id: `cf-${c.id}`
            };
          });
        contestsToSave = [...contestsToSave, ...cfContests];
        console.log(`Fetched ${cfContests.length} upcoming contests from Codeforces.`);
      }
    }
  } catch (err: any) {
    console.warn('Failed to fetch from Codeforces API directly:', err.message);
  }

  try {
    // Attempt Kontests API (which aggregates LeetCode, CodeChef, AtCoder, HackerRank, HackerEarth)
    const kontestsResponse = await fetch('https://kontests.net/api/v1/all');
    if (kontestsResponse.ok) {
      const kData: any[] = await kontestsResponse.json() as any;
      const mapped = kData
        .filter((c: any) => {
          const start = new Date(c.start_time);
          return start > new Date() && c.site !== 'Codeforces'; // Codeforces handled separately or merged
        })
        .map((c: any) => {
          let platform = c.site;
          // Normalize platforms
          if (platform.toLowerCase().includes('leetcode')) platform = 'LeetCode';
          else if (platform.toLowerCase().includes('codechef')) platform = 'CodeChef';
          else if (platform.toLowerCase().includes('atcoder')) platform = 'AtCoder';
          else if (platform.toLowerCase().includes('hackerrank')) platform = 'HackerRank';
          else if (platform.toLowerCase().includes('hackerearth')) platform = 'HackerEarth';

          const durationMinutes = Math.round(parseFloat(c.duration) / 60) || 120;
          return {
            name: c.name,
            platform,
            division: c.name.includes('Div') ? c.name.match(/Div\s*\d+/i)?.[0] || 'Open' : 'Open',
            start_time: c.start_time,
            duration_minutes: durationMinutes,
            registration_url: c.url,
            external_id: `k-${c.site.toLowerCase()}-${c.name.replace(/\s+/g, '-').toLowerCase()}-${c.start_time}`
          };
        });
      contestsToSave = [...contestsToSave, ...mapped];
      console.log(`Fetched ${mapped.length} upcoming contests from Kontests API.`);
    }
  } catch (err: any) {
    console.warn('Failed to fetch from Kontests API:', err.message);
  }
  // Supplement mock contests for platforms that have 0 upcoming contests
  const targetPlatforms = ['Codeforces', 'LeetCode', 'CodeChef', 'AtCoder', 'HackerRank', 'HackerEarth'];
  const platformsWithContests = new Set(contestsToSave.map(c => c.platform.toLowerCase()));
  
  const missingPlatforms = targetPlatforms.filter(p => !platformsWithContests.has(p.toLowerCase()));
  if (missingPlatforms.length > 0) {
    console.log(`Missing platforms from API fetch: ${missingPlatforms.join(', ')}. Supplementing mock contests...`);
    const allMocks = generateMockContests();
    const supplementedMocks = allMocks.filter(c => missingPlatforms.includes(c.platform));
    contestsToSave = [...contestsToSave, ...supplementedMocks];
    source = source === 'API' ? 'API + Mock Supplement' : source;
  }
  // Save contests to database
  let savedCount = 0;
  for (const c of contestsToSave) {
    try {
      const id = crypto.randomUUID();
      // UPSERT or Insert Ignore on external_id
      const existing = await all<{ id: string }>('SELECT id FROM contests WHERE external_id = ?', [c.external_id]);
      if (existing.length > 0) {
        // Update details if it exists
        await run(
          `UPDATE contests SET 
            name = ?, 
            division = ?, 
            start_time = ?, 
            duration_minutes = ?, 
            registration_url = ?
           WHERE external_id = ?`,
          [c.name, c.division || null, c.start_time, c.duration_minutes, c.registration_url, c.external_id]
        );
      } else {
        await run(
          `INSERT INTO contests (id, name, platform, division, start_time, duration_minutes, registration_url, external_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, c.name, c.platform, c.division || null, c.start_time, c.duration_minutes, c.registration_url, c.external_id]
        );
        savedCount++;
      }
    } catch (err: any) {
      console.error('Error saving contest:', err.message);
    }
  }

  // Remove any stale upcoming contests that were not in the synced list
  const syncedExternalIds = contestsToSave.map(c => c.external_id);
  if (syncedExternalIds.length > 0) {
    try {
      const nowStr = new Date().toISOString();
      const placeholders = syncedExternalIds.map(() => '?').join(',');
      const deleteResult = await run(
        `DELETE FROM contests 
         WHERE datetime(start_time) > datetime(?) 
           AND external_id NOT IN (${placeholders})`,
        [nowStr, ...syncedExternalIds]
      );
      console.log(`Cleared ${deleteResult.changes} stale upcoming contests from DB.`);
    } catch (delErr: any) {
      console.error('Error clearing stale contests:', delErr.message);
    }
  }

  console.log(`Contest aggregation sync complete. Saved ${savedCount} new contests. Source: ${source}`);

  // Retrieve current active contest count
  const allContests = await all<{ count: number }>('SELECT count(*) as count FROM contests');
  return { count: allContests[0]?.count || 0, source };
}
