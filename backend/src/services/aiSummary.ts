import { run, get, all } from '../db.js';
import { queryGemini } from '../utils/ai.js';
import crypto from 'crypto';

interface ConnectedPlatform {
  platform: string;
  rating: number;
  rank: string;
}

interface AnalyticsRow {
  total_contests_available: number;
  total_contests_attended: number;
  current_streak: number;
  favorite_platform: string;
}

interface PastAttendance {
  name: string;
  platform: string;
  attended: number;
  start_time: string;
}

interface UpcomingContest {
  id: string;
  name: string;
  platform: string;
  division: string;
  start_time: string;
  duration_minutes: number;
}

export async function generateUserAiSummary(userId: string): Promise<void> {
  console.log(`[AI Worker] Starting AI precalculation for user: ${userId}`);

  try {
    // 1. Fetch User Profile Name
    const profile = await get<{ name: string }>(
      'SELECT name FROM profiles WHERE user_id = ?',
      [userId]
    );
    const userName = profile?.name || 'User';

    // 2. Fetch Connected Platforms
    const platforms = await all<ConnectedPlatform>(
      'SELECT platform, rating, rank FROM connected_platforms WHERE user_id = ?',
      [userId]
    );

    // 3. Fetch User Analytics
    const analytics = await get<AnalyticsRow>(
      'SELECT * FROM analytics WHERE user_id = ?',
      [userId]
    );

    // 4. Fetch Attendance History (last 20 contests)
    const nowStr = new Date().toISOString();
    const pastAttendance = await all<PastAttendance>(
      `SELECT c.name, c.platform, ca.attended, c.start_time 
       FROM contest_attendance ca
       JOIN contests c ON ca.contest_id = c.id
       WHERE ca.user_id = ? AND datetime(c.start_time) <= datetime(?)
       ORDER BY c.start_time DESC LIMIT 20`,
      [userId, nowStr]
    );

    // 5. Fetch Upcoming Contests
    const upcomingContests = await all<UpcomingContest>(
      `SELECT id, name, platform, division, start_time, duration_minutes 
       FROM contests 
       WHERE datetime(start_time) > datetime(?)
       ORDER BY start_time ASC LIMIT 10`,
      [nowStr]
    );

    // 6. Generate Rating History (if empty) to ensure chart data exists
    for (const p of platforms) {
      if (p.rating === null) {
        console.log(`[AI Worker] Skipping rating history generation for platform ${p.platform} because rating is null`);
        continue;
      }
      const existingHistory = await all(
        'SELECT rating FROM rating_history WHERE user_id = ? AND platform = ?',
        [userId, p.platform]
      );
      if (existingHistory.length === 0) {
        console.log(`[AI Worker] Generating rating history for platform: ${p.platform}`);
        const baseRating = p.rating;
        const now = new Date();
        // Insert 6 historical data points
        for (let i = 5; i >= 0; i--) {
          const recordedAt = new Date(now.getTime() - i * 5 * 24 * 60 * 60 * 1000); // 5 days intervals
          const ratingDev = baseRating - (i * 25) + (Math.round(Math.sin(i) * 30));
          await run(
            `INSERT OR IGNORE INTO rating_history (user_id, platform, rating, recorded_at)
             VALUES (?, ?, ?, ?)`,
            [userId, p.platform, Math.max(100, ratingDev), recordedAt.toISOString()]
          );
        }
      }
    }

    // -------------------------------------------------------------
    // TASK A: Generate Strengths, Weaknesses, and Heatmap JSON
    // -------------------------------------------------------------
    const ratedPlatforms = platforms.filter(p => p.rating !== null);
    const maxRating = ratedPlatforms.length > 0 ? Math.max(...ratedPlatforms.map(p => p.rating)) : null;
    
    let weaknessesResult: string;

    if (maxRating === null) {
      const fallbackHeatmap: Record<string, number> = {
        'Arrays': 0,
        'Greedy': 0,
        'Binary Search': 0,
        'Math': 0,
        'Recursion': 0,
        'Strings': 0,
        'DP': 0,
        'Trees': 0,
        'Graphs': 0,
        'Bitmask': 0
      };

      const fallbackWeaknesses = {
        strengths: ['Profile not verified'],
        weaknesses: ['Profile not verified'],
        recommendations: [
          'Please connect your developer profiles (e.g., Codeforces, LeetCode, CodeChef, AtCoder) in the settings to sync rating data and unlock personalized AI strengths, weaknesses, and recommendations.'
        ],
        heatmap: fallbackHeatmap
      };
      weaknessesResult = JSON.stringify(fallbackWeaknesses);
    } else {
      // Algorithmic Fallback Definition
      const fallbackHeatmap: Record<string, number> = {
        'Arrays': Math.round(50 + Math.min(50, maxRating / 25)),
        'Greedy': Math.round(40 + Math.min(50, maxRating / 30)),
        'Binary Search': Math.round(35 + Math.min(60, maxRating / 32)),
        'Math': Math.round(30 + Math.min(65, maxRating / 35)),
        'Recursion': Math.round(30 + Math.min(60, maxRating / 35)),
        'Strings': Math.round(25 + Math.min(55, maxRating / 45)),
        'DP': Math.round(20 + Math.min(60, maxRating / 40)),
        'Trees': Math.round(20 + Math.min(60, maxRating / 42)),
        'Graphs': Math.round(15 + Math.min(50, maxRating / 50)),
        'Bitmask': Math.round(10 + Math.min(70, maxRating / 60))
      };

      const fallbackWeaknesses = {
        strengths: maxRating > 1600 ? ['Arrays', 'Greedy', 'Binary Search', 'Math'] : ['Arrays', 'Greedy'],
        weaknesses: maxRating > 1800 ? ['Graphs', 'Bitmask'] : ['DP', 'Graphs', 'Trees'],
        recommendations: [
          'Practice DP rating ladder problems on Codeforces to improve dynamic programming logic.',
          'Explore Breadth-First Search (BFS) and Depth-First Search (DFS) templates to solidify Graph basics.',
          'Improve contest speed: try solving Division Div. 2 problems A & B in under 20 minutes.'
        ],
        heatmap: fallbackHeatmap
      };

      weaknessesResult = JSON.stringify(fallbackWeaknesses);

      if (process.env.GEMINI_API_KEY) {
        const weaknessPrompt = `
          You are an expert Competitive Programming Coach. Analyze this user's profile to extract their topic strengths, weaknesses, and a skill heatmap:
          User Max Rating: ${maxRating}
          Connected Platforms: ${JSON.stringify(ratedPlatforms)}
          Attendance History (last 20 contests): ${JSON.stringify(pastAttendance)}
          
          Estimate their rating level (0 to 100) across these 10 topics: "Arrays", "Greedy", "Binary Search", "Math", "Recursion", "Strings", "DP", "Trees", "Graphs", "Bitmask".
          
          Generate a JSON output:
          {
            "strengths": ["<topic1>", "<topic2>"],
            "weaknesses": ["<topic3>", "<topic4>"],
            "recommendations": [
              "Actionable strategy recommendation 1",
              "Actionable strategy recommendation 2",
              "Actionable strategy recommendation 3"
            ],
            "heatmap": {
              "Arrays": <integer 0-100>,
              "Greedy": <integer 0-100>,
              "Binary Search": <integer 0-100>,
              "Math": <integer 0-100>,
              "Recursion": <integer 0-100>,
              "Strings": <integer 0-100>,
              "DP": <integer 0-100>,
              "Trees": <integer 0-100>,
              "Graphs": <integer 0-100>,
              "Bitmask": <integer 0-100>
            }
          }
          Return ONLY raw JSON. No markdown wrappers.
        `;
        const aiText = await queryGemini(weaknessPrompt, JSON.stringify(fallbackWeaknesses));
        try {
          const clean = aiText.replace(/```json/g, '').replace(/```/g, '').trim();
          JSON.parse(clean); // Validate JSON parsing
          weaknessesResult = clean;
        } catch (e) {
          console.warn('[AI Worker] Weakness parsing failed, using fallback.');
        }
      }
    }

    // -------------------------------------------------------------
    // TASK B: Generate Daily AI Coach Markdown
    // -------------------------------------------------------------
    const currentHour = new Date().getHours();
    const greeting = currentHour < 12 ? 'Good Morning' : currentHour < 17 ? 'Good Afternoon' : 'Good Evening';
    
    // Find next upcoming contest
    const nextContest = upcomingContests.length > 0 ? upcomingContests[0] : null;
    let upcomingLine = 'No contests scheduled for the next 48 hours.';
    if (nextContest) {
      const timeDiffMs = new Date(nextContest.start_time).getTime() - Date.now();
      const hoursLeft = Math.round(timeDiffMs / (60 * 60 * 1000));
      upcomingLine = `**${nextContest.name}** starting in **${hoursLeft} hours** on ${nextContest.platform}.`;
    }

    let coachResultText: string;

    if (maxRating === null) {
      const fallbackCoachText = `
### 🔌 Connect Your Profiles
Hello ${userName}! Welcome to ContestHub.

To get personalized daily coaching, problem recommendations, and target study plans, please connect your active competitive programming profiles (Codeforces, LeetCode, CodeChef, or AtCoder) in the **My Profiles** tab.

Once connected, our AI engine will analyze your actual rating, contest history, and solved problems to generate tailored guidance and target challenges!
      `.trim();

      coachResultText = fallbackCoachText;

      if (process.env.GEMINI_API_KEY) {
        const coachPrompt = `
          You are an expert Competitive Programming Coach. The user has no connected profiles or synchronized rating data.
          Generate a daily coaching welcome/guide in Markdown urging them to connect their Codeforces, LeetCode, CodeChef, or AtCoder profiles.
          Do NOT invent mock coding challenges, ratings, or streaks.
          Explain the benefits of connecting (e.g. customized target ratings, tracking strengths/weaknesses, contest readiness scoring).
          Keep it professional, encouraging, and under 200 words.
        `;
        coachResultText = await queryGemini(coachPrompt, fallbackCoachText);
      }
    } else {
      const fallbackCoachText = `
### 💡 Preparation Status
${greeting} ${userName}! Keep up your momentum.
Upcoming schedule: ${upcomingLine}

### 🧠 Today's Focus
- **Binary Search**: Practice lower_bound / upper_bound searches on ranges.
- **Greedy Optimization**: Solve logic-intensive selection schedules.

### 🏋️ Suggested Practice
- **2 Greedy Problems** (CF Div. 2 rating level ~1400)
- **1 Binary Search Problem** (LeetCode Medium)

### ⏱️ Estimated Study Time
**90 Minutes** of focused problem-solving.
      `.trim();

      coachResultText = fallbackCoachText;

      if (process.env.GEMINI_API_KEY) {
        const coachPrompt = `
          You are an expert Competitive Programming Coach. Generate a personalized Daily Coaching card in Markdown:
          Greeting: ${greeting} ${userName}
          User Stats: Rating ${maxRating}, Streak ${analytics?.current_streak || 0}, Attended Contests ${analytics?.total_contests_attended || 0}
          Next Upcoming Contest: ${nextContest ? nextContest.name + ' in ' + nextContest.platform : 'None'}
          Strengths/Weaknesses: ${weaknessesResult}
          
          Provide:
          1. Greeting & status update.
          2. Today's Focus: 2 skills.
          3. Suggested Practice: specific target problems count (e.g. 2 Graph, 1 DP).
          4. Estimated Study Time: total minutes (e.g. 90 Minutes).
          Keep it highly professional, inspiring, and under 250 words.
        `;
        coachResultText = await queryGemini(coachPrompt, fallbackCoachText);
      }
    }

    // Write Coach Cache Table
    await run(
      `INSERT OR REPLACE INTO ai_coaching_cache (user_id, coach_text, weaknesses_json, updated_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
      [userId, coachResultText, weaknessesResult]
    );
    console.log('[AI Worker] Successfully saved coaching and weakness caches.');

    // -------------------------------------------------------------
    // TASK C: Generate Contest Readiness Scores per Upcoming Contest
    // -------------------------------------------------------------
    for (const contest of upcomingContests) {
      const platformProfile = platforms.find(p => p.platform.toLowerCase() === contest.platform.toLowerCase());
      const hasPlatformRating = platformProfile && platformProfile.rating !== null;

      let score = 0;
      let readinessResultString: string;

      if (!hasPlatformRating) {
        // Skip estimation and save Rating unavailable indicator
        const fallbackReadiness = {
          score: null,
          strengthAreas: [],
          riskAreas: [],
          predictedPreparedness: 'Rating unavailable. Please connect or sync your profile for this platform to calculate readiness.',
          factors: {
            ratingMatch: 'Rating unavailable',
            pastPerformance: 'Data not synced',
            platformFamiliarity: platformProfile ? 'Connected' : 'Unconnected',
            skillMatch: 'Rating unavailable'
          }
        };
        readinessResultString = JSON.stringify(fallbackReadiness);
        score = 0;
      } else {
        // Analyze readiness factors using actual platform rating
        score = 50;
        score += 20; // familiarity boost (since platform profile is connected and has rating)
        
        const targetRating = platformProfile.rating;
        const division = contest.division ? contest.division.toLowerCase() : '';
        
        let ratingAdjustment = 0;
        if (division.includes('div. 1') || division.includes('grand')) {
          ratingAdjustment = targetRating >= 1900 ? 25 : targetRating >= 1600 ? 5 : -25;
        } else if (division.includes('div. 2') || division.includes('abc')) {
          ratingAdjustment = targetRating >= 1600 ? 25 : targetRating >= 1300 ? 10 : -10;
        } else if (division.includes('div. 3') || division.includes('weekly')) {
          ratingAdjustment = targetRating >= 1300 ? 25 : targetRating >= 1000 ? 15 : 0;
        }
        
        score += ratingAdjustment;
        score = Math.max(5, Math.min(98, score));

        const fallbackReadiness = {
          score,
          strengthAreas: [`Familiarity with ${contest.platform}`, 'Arrays/Greedy'],
          riskAreas: division.includes('div. 1') ? ['Advanced Dynamic Programming', 'Graph Segment Trees'] : ['Time pressure', 'DP transitions'],
          predictedPreparedness: score >= 75 ? 'Excellent preparation. Ready to solve up to problem C/D.' : score >= 50 ? 'Moderate preparedness. Focus on speed in problems A & B.' : 'Challenging. Review division logs and practice previous contest tasks beforehand.',
          factors: {
            ratingMatch: ratingAdjustment >= 10 ? 'High' : ratingAdjustment >= 0 ? 'Medium' : 'Low',
            pastPerformance: analytics?.total_contests_attended && analytics.total_contests_attended > 5 ? 'Stable' : 'Insufficient Data',
            platformFamiliarity: 'Strong',
            skillMatch: score >= 65 ? 'Optimal' : 'Sub-optimal'
          }
        };

        readinessResultString = JSON.stringify(fallbackReadiness);

        if (process.env.GEMINI_API_KEY) {
          const readinessPrompt = `
            You are an expert Competitive Programming Coach. Calculate user readiness for this upcoming contest:
            Contest: ${contest.name} (Platform: ${contest.platform}, Division: ${contest.division})
            User handles & ratings: ${JSON.stringify(platforms)}
            User Strengths/Weaknesses: ${weaknessesResult}
            
            Provide a JSON payload:
            {
              "score": <integer 0-100 representing preparedness rating>,
              "strengthAreas": ["Area 1", "Area 2"],
              "riskAreas": ["Risk 1", "Risk 2"],
              "predictedPreparedness": "1-2 sentence prediction of their performance during the contest",
              "factors": {
                "ratingMatch": "High" | "Medium" | "Low",
                "pastPerformance": "Strong" | "Moderate" | "Weak",
                "platformFamiliarity": "Strong" | "Moderate" | "Weak",
                "skillMatch": "High" | "Medium" | "Low"
              }
            }
            Return ONLY raw JSON. No markdown wrappers.
          `;
          const aiReadinessText = await queryGemini(readinessPrompt, JSON.stringify(fallbackReadiness));
          try {
            const clean = aiReadinessText.replace(/```json/g, '').replace(/```/g, '').trim();
            const parsed = JSON.parse(clean);
            readinessResultString = clean;
            score = parsed.score || score;
          } catch (e) {
            console.warn('[AI Worker] Readiness parsing failed, using fallback.');
          }
        }
      }

      // Write Contest Readiness Cache Table
      await run(
        `INSERT OR REPLACE INTO contest_readiness_cache (user_id, contest_id, readiness_score, readiness_data_json, updated_at)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [userId, contest.id, score, readinessResultString]
      );
    }
    console.log(`[AI Worker] Finished readiness calculations for user: ${userId}`);

  } catch (err: any) {
    console.error(`[AI Worker] Error during user AI summary generation:`, err.message);
  }
}
