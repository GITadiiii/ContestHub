import React, { useState, useEffect } from 'react';
import { api } from '../utils/api.ts';
import { PlatformIcon } from './WeeklyPlanner.tsx';
import { 
  Trophy, Flame, Percent, CheckSquare, Sparkles, 
  ArrowUpRight, Clock, RefreshCw, CalendarCheck
} from 'lucide-react';

interface AnalyticsData {
  totalAvailable: number;
  totalAttended: number;
  attendancePercentage: number;
  streak: number;
  favoritePlatform: string;
}

export default function DashboardOverview({ setActiveTab }: { setActiveTab: (tab: string) => void }) {
  const [stats, setStats] = useState<AnalyticsData | null>(null);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [todayContests, setTodayContests] = useState<any[]>([]);
  const [readinessList, setReadinessList] = useState<any[]>([]);
  const [selectedReadinessIdx, setSelectedReadinessIdx] = useState<number>(0);
  const [coachText, setCoachText] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadingAI, setLoadingAI] = useState(true);

  const fetchDashboardData = async () => {
    setLoading(true);
    setLoadingAI(true);
    try {
      // Fetch analytics
      const analyticsData = await api.get('/analytics');
      setStats(analyticsData);

      // Fetch today's contests
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
      const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
      const todayData = await api.get(`/contests?from=${startOfDay}&to=${endOfDay}`);
      const filteredToday = todayData.filter((c: any) => {
        const startTime = new Date(c.start_time).getTime();
        const endTime = startTime + c.duration_minutes * 60 * 1000;
        return startTime > Date.now() && endTime >= Date.now();
      });
      setTodayContests(filteredToday);

      // Fetch AI recommendations
      const recs = await api.get('/recommendations');
      setRecommendations(recs.recommendations || []);

    } catch (err) {
      console.error('Error fetching dashboard overview data:', err);
    } finally {
      setLoading(false);
    }

    // Fetch AI updates in parallel after main data loads
    try {
      const [coachData, readinessData] = await Promise.all([
        api.get('/ai/coach'),
        api.get('/ai/readiness')
      ]);
      setCoachText(coachData.coach || '');
      setReadinessList(readinessData || []);
    } catch (aiErr) {
      console.error('Error fetching AI data:', aiErr);
    } finally {
      setLoadingAI(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const getCountdown = (dateStr: string) => {
    const diff = new Date(dateStr).getTime() - new Date().getTime();
    if (diff <= 0) return 'Started';
    const hours = Math.floor(diff / (60 * 60 * 1000));
    const mins = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
    return `${hours}h ${mins}m`;
  };

  return (
    <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#090d16]">
      {/* Welcome banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-900/60 via-purple-950/40 to-slate-900 border border-indigo-500/20 p-6 md:p-8 mb-8">
        <div className="absolute top-0 right-0 w-80 h-full bg-indigo-500/5 rounded-full blur-[100px] pointer-events-none"></div>
        <div className="relative z-10 max-w-xl">
          <span className="text-[10px] font-bold text-indigo-400 font-mono tracking-wider uppercase bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-full">
            CP_DASHBOARD_ACTIVE
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white mt-3 leading-normal">
            Simplify Your Competitive Programming Calendar
          </h1>
          <p className="text-sm text-slate-300 mt-2">
            ContestHub aggregates timelines across six platforms into a single weekly agenda. Mark items completed to track streak goals.
          </p>
          <div className="flex gap-3 mt-6">
            <button
              onClick={() => setActiveTab('planner')}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs px-4 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-lg shadow-indigo-500/10"
            >
              Open Planner <CalendarCheck className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveTab('upcoming')}
              className="bg-[#0f172a] hover:bg-[#1e293b] border border-slate-800 hover:border-slate-700 text-slate-300 font-semibold text-xs px-4 py-2.5 rounded-lg transition-colors"
            >
              View All Catalog
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-500 font-mono">LOADING_ANALYTICS_METRICS...</p>
        </div>
      ) : (
        <>
          {/* Key Statistics Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div className="bg-[#0f172a]/60 border border-slate-800/80 rounded-xl p-4.5 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 font-mono block">ATTENDED</span>
                <span className="text-2xl font-black text-slate-100 mt-1 block">{stats?.totalAttended || 0}</span>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <CheckSquare className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-[#0f172a]/60 border border-slate-800/80 rounded-xl p-4.5 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 font-mono block">AGGREGATED</span>
                <span className="text-2xl font-black text-slate-100 mt-1 block">{stats?.totalAvailable || 0}</span>
              </div>
              <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                <Trophy className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-[#0f172a]/60 border border-slate-800/80 rounded-xl p-4.5 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 font-mono block">ACTIVE STREAK</span>
                <span className="text-2xl font-black text-orange-400 mt-1 block flex items-center gap-1.5">
                  <Flame className="w-5 h-5 text-orange-500 fill-orange-500 shrink-0" />
                  {stats?.streak || 0}
                </span>
              </div>
              <div className="w-10 h-10 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-400">
                <Flame className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-[#0f172a]/60 border border-slate-800/80 rounded-xl p-4.5 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 font-mono block">ATTENDANCE RATE</span>
                <span className="text-2xl font-black text-slate-100 mt-1 block">{stats?.attendancePercentage || 0}%</span>
              </div>
              <div className="w-10 h-10 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                <Percent className="w-5 h-5" />
              </div>
            </div>
          </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Panel: Today's contests list & Daily AI Coach */}
          <div className="lg:col-span-2 flex flex-col gap-6">
            {/* Scheduled for Today */}
            <div className="bg-[#0f172a]/40 border border-slate-800/80 rounded-xl p-5">
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-slate-200 text-sm tracking-wide">Scheduled for Today</h3>
                <span className="text-[10px] text-slate-500 font-mono">{todayContests.length} ACTIVE</span>
              </div>

              <div className="space-y-3">
                {todayContests.length === 0 ? (
                  <div className="py-8 text-center bg-slate-950/20 border border-dashed border-slate-800 rounded-xl">
                    <p className="text-xs text-slate-500 font-mono italic">No Contest Scheduled</p>
                  </div>
                ) : (
                  todayContests.map((c) => (
                    <div key={c.id} className="p-3.5 bg-[#0f172a] border border-slate-800/80 rounded-lg flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <PlatformIcon platform={c.platform} className="w-7 h-7 shrink-0" />
                        <div className="min-w-0">
                          <h4 className="font-bold text-xs text-slate-200 truncate">{c.name}</h4>
                          <div className="flex items-center gap-3 text-[10px] text-slate-500 font-mono mt-0.5">
                            <span>PLATFORM: {c.platform}</span>
                            <span>DURATION: {c.duration_minutes}m</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-xs font-semibold text-indigo-400 font-mono">{getCountdown(c.start_time)}</p>
                        {c.registration_url && (
                          <a
                            href={c.registration_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[10px] text-slate-400 hover:text-indigo-400 flex items-center justify-end gap-0.5 mt-1 underline"
                          >
                            Register <ArrowUpRight className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Daily AI Coach Panel */}
            <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-5 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/5 rounded-full blur-2xl pointer-events-none"></div>
              <div className="flex items-center gap-2 mb-4">
                <Sparkles className="w-4.5 h-4.5 text-indigo-400" />
                <h3 className="font-bold text-slate-200 text-sm tracking-wide">Daily AI Coach</h3>
              </div>
              
              {loadingAI ? (
                <div className="space-y-2.5 animate-pulse py-2">
                  <div className="h-4 bg-slate-800 rounded w-1/3"></div>
                  <div className="h-3 bg-slate-800 rounded w-full"></div>
                  <div className="h-3 bg-slate-800 rounded w-5/6"></div>
                </div>
              ) : (
                <div className="prose prose-invert max-w-none text-xs text-slate-300 leading-relaxed space-y-3 font-sans">
                  {coachText.split('\n\n').map((para, pIdx) => {
                    if (para.startsWith('###') || para.startsWith('##')) {
                      const cleanHeading = para.replace(/###/g, '').replace(/##/g, '').trim();
                      return <h4 key={pIdx} className="font-bold text-slate-200 text-xs mt-3 uppercase tracking-wider font-mono text-indigo-400">{cleanHeading}</h4>;
                    }
                    if (para.startsWith('**') && para.endsWith('**')) {
                      return <p key={pIdx} className="text-slate-200 font-semibold">{para.replace(/\*\*/g, '')}</p>;
                    }
                    return <p key={pIdx}>{para}</p>;
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Contest Readiness & AI Recommendations */}
          <div className="flex flex-col gap-6">
            {/* Contest Readiness Score Card */}
            <div className="bg-[#0f172a]/60 border border-slate-800/80 rounded-xl p-5 flex flex-col items-center text-center relative overflow-hidden">
              <div className="absolute top-0 left-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none"></div>
              
              <div className="w-full flex items-center justify-between mb-4">
                <div className="flex items-center gap-1.5">
                  <CalendarCheck className="w-4.5 h-4.5 text-indigo-400" />
                  <h3 className="font-bold text-slate-200 text-sm tracking-wide">Contest Readiness</h3>
                </div>
                {readinessList.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setSelectedReadinessIdx((prev) => (prev === 0 ? readinessList.length - 1 : prev - 1))}
                      className="w-5 h-5 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-[10px]"
                    >
                      &lt;
                    </button>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {selectedReadinessIdx + 1}/{readinessList.length}
                    </span>
                    <button
                      onClick={() => setSelectedReadinessIdx((prev) => (prev === readinessList.length - 1 ? 0 : prev + 1))}
                      className="w-5 h-5 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-[10px]"
                    >
                      &gt;
                    </button>
                  </div>
                )}
              </div>

              {loadingAI ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 w-full animate-pulse">
                  <div className="w-20 h-20 rounded-full bg-slate-800/30"></div>
                  <div className="h-3 bg-slate-800 rounded w-3/4"></div>
                  <div className="h-3 bg-slate-800 rounded w-1/2"></div>
                </div>
              ) : readinessList.length === 0 ? (
                <div className="py-8 text-center w-full">
                  <p className="text-xs text-slate-500 font-mono leading-relaxed">
                    No upcoming connected platform contests to analyze readiness. Connect your profiles in settings.
                  </p>
                </div>
              ) : (() => {
                const active = readinessList[selectedReadinessIdx] || {};
                const score = active.score || 0;
                return (
                  <div className="flex flex-col items-center gap-4 w-full">
                    {/* Active Contest Name */}
                    <div className="w-full text-left bg-slate-950/40 border border-slate-800/60 p-2.5 rounded-lg">
                      <span className="text-[9px] font-bold text-indigo-400 font-mono uppercase block">{active.platform}</span>
                      <h4 className="font-bold text-xs text-slate-200 truncate mt-0.5">{active.name}</h4>
                    </div>

                    <div className="flex items-center gap-5 w-full">
                      {/* Radial Progress */}
                      <div className="relative flex items-center justify-center w-20 h-20 shrink-0">
                        <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                          <circle cx="50" cy="50" r="40" className="stroke-slate-800/40" strokeWidth="9" fill="transparent" />
                          <circle
                            cx="50" cy="50" r="40"
                            stroke={score >= 75 ? '#10b981' : '#6366f1'}
                            strokeWidth="9"
                            fill="transparent"
                            strokeDasharray="251.2"
                            strokeDashoffset={251.2 - (251.2 * score) / 100}
                            strokeLinecap="round"
                            className="transition-all duration-1000 ease-out"
                            style={{
                              filter: `drop-shadow(0 0 6px ${score >= 75 ? 'rgba(16,185,129,0.3)' : 'rgba(99,102,241,0.3)'})`
                            }}
                          />
                        </svg>
                        <div className="absolute flex flex-col items-center justify-center">
                          <span className="text-lg font-black text-white font-mono">
                            {active.score !== null ? `${active.score}%` : 'N/A'}
                          </span>
                          <span className="text-[7px] font-bold text-slate-500 font-mono tracking-widest uppercase">SCORE</span>
                        </div>
                      </div>

                      {/* Factors grid */}
                      <div className="grid grid-cols-2 gap-2 text-left w-full text-[9px] font-mono">
                        <div className="bg-slate-950/20 border border-slate-800/40 p-1.5 rounded">
                          <span className="text-slate-500 block text-[8px]">RATING MATCH</span>
                          <span className={`font-bold ${active.factors?.ratingMatch === 'High' ? 'text-emerald-400' : active.factors?.ratingMatch === 'Low' ? 'text-rose-400' : 'text-indigo-400'}`}>
                            {active.factors?.ratingMatch || 'Medium'}
                          </span>
                        </div>
                        <div className="bg-slate-950/20 border border-slate-800/40 p-1.5 rounded">
                          <span className="text-slate-500 block text-[8px]">CONSISTENCY</span>
                          <span className="text-slate-300 font-bold">{active.factors?.pastPerformance || 'Moderate'}</span>
                        </div>
                        <div className="bg-slate-950/20 border border-slate-800/40 p-1.5 rounded">
                          <span className="text-slate-500 block text-[8px]">PLATFORM FAM.</span>
                          <span className={`font-bold ${active.factors?.platformFamiliarity === 'Strong' ? 'text-emerald-400' : 'text-slate-400'}`}>
                            {active.factors?.platformFamiliarity || 'Moderate'}
                          </span>
                        </div>
                        <div className="bg-slate-950/20 border border-slate-800/40 p-1.5 rounded">
                          <span className="text-slate-500 block text-[8px]">SKILL PROFILE</span>
                          <span className={`font-bold ${active.factors?.skillMatch === 'High' || active.factors?.skillMatch === 'Optimal' ? 'text-emerald-400' : 'text-indigo-400'}`}>
                            {active.factors?.skillMatch || 'Medium'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Strengths & Risks */}
                    <div className="w-full grid grid-cols-2 gap-3 text-left border-t border-slate-800/60 pt-3">
                      <div>
                        <span className="text-[8px] font-bold text-slate-500 font-mono tracking-wider block mb-1">STRENGTH AREAS</span>
                        <ul className="space-y-1">
                          {(active.strengthAreas || ['Arrays/Greedy']).map((s: string, idx: number) => (
                            <li key={idx} className="text-[10px] text-emerald-400 flex items-start gap-1">
                              <span className="shrink-0 text-[8px]">✓</span> <span className="leading-tight truncate">{s}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <span className="text-[8px] font-bold text-slate-500 font-mono tracking-wider block mb-1">RISK AREAS</span>
                        <ul className="space-y-1">
                          {(active.riskAreas || ['Time Management']).map((r: string, idx: number) => (
                            <li key={idx} className="text-[10px] text-indigo-300 flex items-start gap-1">
                              <span className="shrink-0 text-[8px]">⚠</span> <span className="leading-tight truncate">{r}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Summary Prediction */}
                    <div className="text-[10px] text-slate-400 leading-relaxed text-left border-t border-slate-800/60 pt-2.5 w-full">
                      💡 <span className="italic">{active.predictedPreparedness}</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Glowing AI Recommendations */}
            <div className="bg-indigo-950/10 border border-indigo-500/20 rounded-xl p-5 relative overflow-hidden flex flex-col justify-between min-h-[350px]">
              <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none animate-pulse-glow"></div>

              <div>
                <div className="flex items-center gap-1.5 mb-4">
                  <Sparkles className="w-4.5 h-4.5 text-indigo-400" />
                  <h3 className="font-bold text-slate-200 text-sm tracking-wide">Recommended For You</h3>
                </div>

                <div className="space-y-4">
                  {recommendations.length === 0 ? (
                    <p className="text-xs text-slate-500 leading-relaxed font-mono">
                      Connect your developer accounts (Codeforces, LeetCode, etc.) in settings to unlock custom profile recommendations.
                    </p>
                  ) : (
                    recommendations.map((c, idx) => (
                      <div key={c.id} className="p-3 bg-[#0d1321]/80 border border-indigo-500/10 hover:border-indigo-500/25 rounded-lg transition-all">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[9px] font-bold font-mono text-indigo-400 uppercase">
                            RECOMMENDATION #{idx + 1}
                          </span>
                          <PlatformIcon platform={c.platform} className="w-4.5 h-4.5" />
                        </div>
                        <h4 className="font-bold text-xs text-slate-100 truncate leading-snug">{c.name}</h4>
                        <p className="text-[10px] text-slate-400 leading-relaxed mt-1.5">
                          💡 <span className="italic">{c.recommendationReason}</span>
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {recommendations.length > 0 && (
                <button
                  onClick={() => setActiveTab('upcoming')}
                  className="w-full bg-[#0d1321]/80 hover:bg-[#121929] border border-indigo-500/25 text-indigo-300 font-semibold text-xs py-2 rounded-lg mt-4 transition-colors flex items-center justify-center gap-1"
                >
                  Explore All Contests <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
        </>
      )}
    </main>
  );
}
export { DashboardOverview };
