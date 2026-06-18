import React, { useState, useEffect } from 'react';
import { api } from '../utils/api.ts';
import { BarChart3, Trophy, Flame, CheckSquare, RefreshCw, Sparkles, Award } from 'lucide-react';

interface MonthlyData {
  month: string;
  count: number;
}

interface PlatformData {
  platform: string;
  count: number;
}

interface AnalyticsPayload {
  totalAvailable: number;
  totalAttended: number;
  attendancePercentage: number;
  streak: number;
  favoritePlatform: string;
  platformBreakdown: PlatformData[];
  monthlyParticipation: MonthlyData[];
  ratingHistory: Record<string, { rating: number; date: string }[]>;
}

interface WeaknessPayload {
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  heatmap: Record<string, number>;
}

export default function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [weaknessData, setWeaknessData] = useState<WeaknessPayload | null>(null);
  const [selectedPlatformChart, setSelectedPlatformChart] = useState<string>('codeforces');
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const [resStats, resWeakness] = await Promise.all([
        api.get('/analytics'),
        api.get('/ai/weakness')
      ]);
      setData(resStats);
      setWeaknessData(resWeakness);
      
      // Auto-select first available platform history
      if (resStats.ratingHistory) {
        const platforms = Object.keys(resStats.ratingHistory);
        if (platforms.length > 0 && !platforms.includes(selectedPlatformChart)) {
          setSelectedPlatformChart(platforms[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const maxMonthlyCount = data?.monthlyParticipation.reduce((max, d) => Math.max(max, d.count), 0) || 1;
  const maxPlatformCount = data?.platformBreakdown.reduce((max, d) => Math.max(max, d.count), 0) || 1;

  const getPlatformProgressColor = (platform: string) => {
    switch (platform.toLowerCase()) {
      case 'codeforces': return 'bg-orange-500';
      case 'leetcode': return 'bg-yellow-500';
      case 'codechef': return 'bg-amber-600';
      case 'atcoder': return 'bg-red-500';
      case 'hackerrank': return 'bg-emerald-500';
      case 'hackerearth': return 'bg-blue-500';
      default: return 'bg-indigo-500';
    }
  };

  const isUnverified = weaknessData?.strengths && weaknessData.strengths.includes('Profile not verified');

  const getHeatmapColor = (score: number) => {
    if (isUnverified) return 'bg-slate-800/40 border-slate-800/60 text-slate-500';
    if (score >= 65) return 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400';
    if (score >= 35) return 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400';
    return 'bg-slate-800/40 border-slate-800/60 text-slate-400';
  };

  const getHeatmapLabel = (score: number) => {
    if (isUnverified) return 'UNVERIFIED';
    if (score >= 65) return 'EXPERT';
    if (score >= 35) return 'INTERMEDIATE';
    return 'BEGINNER';
  };

  // Render SVG Line Chart for Rating Progress
  const renderRatingHistoryChart = () => {
    const history = data?.ratingHistory?.[selectedPlatformChart] || [];
    if (history.length === 0) {
      return (
        <div className="h-48 flex items-center justify-center border border-dashed border-slate-800 rounded-xl bg-slate-950/10 p-4">
          <p className="text-xs text-slate-500 font-mono text-center">
            No rating progress data recorded yet.<br/>Connect your profile in settings and wait for worker update.
          </p>
        </div>
      );
    }

    const minRating = Math.max(0, Math.min(...history.map(h => h.rating)) - 100);
    const maxRating = Math.max(...history.map(h => h.rating)) + 100;
    const ratingRange = maxRating - minRating || 1;

    // SVG coordinates config
    const width = 500;
    const height = 180;
    const paddingLeft = 40;
    const paddingRight = 15;
    const paddingTop = 15;
    const paddingBottom = 25;

    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    // Calculate line coordinates
    const points = history.map((item, idx) => {
      const x = paddingLeft + (idx / (history.length - 1)) * chartWidth;
      const y = paddingTop + chartHeight - ((item.rating - minRating) / ratingRange) * chartHeight;
      return { x, y, ...item };
    });

    const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    
    // Area path under the line
    const areaPath = points.length > 0 
      ? `${linePath} L ${points[points.length - 1].x} ${paddingTop + chartHeight} L ${points[0].x} ${paddingTop + chartHeight} Z`
      : '';

    return (
      <div className="w-full">
        <svg className="w-full h-auto max-h-56" viewBox={`0 0 ${width} ${height}`}>
          {/* Grid lines */}
          <line x1={paddingLeft} y1={paddingTop} x2={width - paddingRight} y2={paddingTop} className="stroke-slate-800/40" strokeWidth="1" strokeDasharray="4 4" />
          <line x1={paddingLeft} y1={paddingTop + chartHeight / 2} x2={width - paddingRight} y2={paddingTop + chartHeight / 2} className="stroke-slate-800/40" strokeWidth="1" strokeDasharray="4 4" />
          <line x1={paddingLeft} y1={paddingTop + chartHeight} x2={width - paddingRight} y2={paddingTop + chartHeight} className="stroke-slate-800/80" strokeWidth="1" />

          {/* Area under line */}
          {areaPath && (
            <path
              d={areaPath}
              fill="url(#chart-gradient)"
              opacity="0.1"
            />
          )}

          {/* Gradient definitions */}
          <defs>
            <linearGradient id="chart-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Line Path */}
          <path
            d={linePath}
            fill="none"
            stroke="#6366f1"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Points & Tooltip text */}
          {points.map((p, idx) => (
            <g key={idx} className="group cursor-pointer">
              <circle
                cx={p.x}
                cy={p.y}
                r="4.5"
                className="fill-slate-900 stroke-indigo-400 hover:fill-indigo-400 transition-all"
                strokeWidth="2"
              />
              {/* Tooltip trigger on hover */}
              <g className="opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                <rect x={p.x - 30} y={p.y - 32} width="60" height="20" rx="4" className="fill-slate-950 stroke-slate-800" strokeWidth="1" />
                <text x={p.x} y={p.y - 18} textAnchor="middle" className="text-[10px] fill-slate-200 font-mono font-bold">{p.rating}</text>
              </g>
            </g>
          ))}

          {/* X Axis Labels */}
          {points.map((p, idx) => (
            <text
              key={idx}
              x={p.x}
              y={height - 8}
              textAnchor="middle"
              className="text-[8px] fill-slate-500 font-mono"
            >
              {p.date}
            </text>
          ))}

          {/* Y Axis Labels */}
          <text x={5} y={paddingTop + 4} className="text-[8px] fill-slate-500 font-mono">{Math.round(maxRating)}</text>
          <text x={5} y={paddingTop + chartHeight / 2 + 3} className="text-[8px] fill-slate-500 font-mono">{Math.round(minRating + ratingRange / 2)}</text>
          <text x={5} y={paddingTop + chartHeight + 3} className="text-[8px] fill-slate-500 font-mono">{Math.round(minRating)}</text>
        </svg>
      </div>
    );
  };

  return (
    <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#090d16]">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-400" /> Performance Analytics
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Analyze skill profiling heatmaps, rating progression growth, and platform consistency trends.
          </p>
        </div>

        <button
          onClick={fetchAnalytics}
          className="bg-[#0f172a] hover:bg-[#1e293b] border border-slate-800 hover:border-slate-700 text-xs text-slate-300 font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Stats
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-500 font-mono">CALCULATING_METRIC_AGGREGATES...</p>
        </div>
      ) : (
        <>
          {/* Key Stat Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div className="bg-[#0f172a]/60 border border-slate-800/80 rounded-xl p-4.5">
              <span className="text-[10px] text-slate-500 font-mono block">TOTAL ATTENDED</span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-slate-100">{data?.totalAttended || 0}</span>
                <span className="text-xs text-slate-500">contests</span>
              </div>
              <div className="w-full bg-slate-900 h-1 rounded-full mt-3 overflow-hidden">
                <div 
                  className="bg-emerald-500 h-full transition-all duration-500" 
                  style={{ width: `${data?.attendancePercentage || 0}%` }}
                ></div>
              </div>
            </div>

            <div className="bg-[#0f172a]/60 border border-slate-800/80 rounded-xl p-4.5">
              <span className="text-[10px] text-slate-500 font-mono block">AGGREGATED DATABASE</span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-slate-100">{data?.totalAvailable || 0}</span>
                <span className="text-xs text-slate-500">available</span>
              </div>
              <div className="w-full bg-slate-900 h-1 rounded-full mt-3 overflow-hidden">
                <div className="bg-indigo-500 h-full w-full"></div>
              </div>
            </div>

            <div className="bg-[#0f172a]/60 border border-slate-800/80 rounded-xl p-4.5">
              <span className="text-[10px] text-slate-500 font-mono block">ACTIVE STREAK</span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <Flame className="w-5 h-5 text-orange-500 fill-orange-500 shrink-0" />
                <span className="text-2xl font-black text-orange-400">{data?.streak || 0}</span>
                <span className="text-xs text-slate-500">consecutive</span>
              </div>
              <p className="text-[9px] text-slate-500 font-mono mt-2 uppercase">STREAK_GOAL: 10 CONTESTS</p>
            </div>

            <div className="bg-[#0f172a]/60 border border-slate-800/80 rounded-xl p-4.5">
              <span className="text-[10px] text-slate-500 font-mono block">FAVORITE PLATFORM</span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-base font-extrabold text-indigo-300 truncate max-w-full">
                  {data?.favoritePlatform === 'None' ? 'No Attended Contests' : data?.favoritePlatform}
                </span>
              </div>
              <p className="text-[9px] text-slate-500 font-mono mt-2 uppercase">MOST_ATTENDED_SCHEDULE</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            {/* Rating Progress Tracker SVG Chart */}
            <div className="bg-[#0f172a]/40 border border-slate-800/80 rounded-xl p-5 flex flex-col lg:col-span-2">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="font-bold text-slate-200 text-sm tracking-wide flex items-center gap-1.5">
                    <Award className="w-4.5 h-4.5 text-indigo-400" /> Rating Progress Tracker
                  </h3>
                  <span className="text-[9px] text-slate-500 font-mono block mt-0.5">HISTORICAL SKILL INDEX GROWTH</span>
                </div>
                {data?.ratingHistory && Object.keys(data.ratingHistory).length > 0 && (
                  <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 p-0.5 rounded-lg">
                    {Object.keys(data.ratingHistory).map((plat) => (
                      <button
                        key={plat}
                        onClick={() => setSelectedPlatformChart(plat)}
                        className={`text-[9px] font-bold px-2 py-1 rounded transition-colors uppercase font-mono ${selectedPlatformChart === plat ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
                      >
                        {plat}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              
              <div className="flex-1 flex items-center justify-center">
                {renderRatingHistoryChart()}
              </div>
            </div>

            {/* Contest Performance Trends */}
            <div className="bg-[#0f172a]/40 border border-slate-800/80 rounded-xl p-5 flex flex-col justify-between">
              <h3 className="font-bold text-slate-200 text-sm tracking-wide">Contest Success Trends</h3>
              
              <div className="space-y-4 my-4">
                <div className="p-3 bg-slate-950/40 border border-slate-800/40 rounded-lg flex justify-between items-center">
                  <div>
                    <span className="text-[9px] font-mono text-slate-500 uppercase">Success Rate (Attended)</span>
                    <span className="text-lg font-black text-slate-100 block mt-0.5">
                      {data?.totalAvailable ? Math.round(((data?.totalAttended || 0) / data.totalAvailable) * 100) : 0}%
                    </span>
                  </div>
                  <div className="text-right text-[10px] text-slate-500 font-mono">
                    <div>Attended: {data?.totalAttended}</div>
                    <div>Missed: {(data?.totalAvailable || 0) - (data?.totalAttended || 0)}</div>
                  </div>
                </div>

                <div className="p-3 bg-slate-950/40 border border-slate-800/40 rounded-lg flex justify-between items-center">
                  <div>
                    <span className="text-[9px] font-mono text-slate-500 uppercase">Monthly Increase</span>
                    <span className="text-lg font-black text-emerald-400 block mt-0.5">
                      +{data?.monthlyParticipation && data.monthlyParticipation.length > 1 ? data.monthlyParticipation[data.monthlyParticipation.length - 1].count : 0}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono italic">Solved count this month</span>
                </div>

                <div className="p-3 bg-slate-950/40 border border-slate-800/40 rounded-lg">
                  <span className="text-[9px] font-mono text-slate-500 uppercase block mb-1">AI Recommendation Reason</span>
                  <p className="text-[10px] text-indigo-300 leading-relaxed italic">
                    {weaknessData?.recommendations && weaknessData.recommendations.length > 0
                      ? weaknessData.recommendations[0]
                      : 'Load analytics logs to receive tailored AI optimization tips.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Skill Heatmap Card */}
            <div className="bg-[#0f172a]/40 border border-slate-800/80 rounded-xl p-5 lg:col-span-2 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-slate-200 text-sm tracking-wide flex items-center gap-1.5">
                  <Sparkles className="w-4.5 h-4.5 text-indigo-400" /> AI Skill Heatmap
                </h3>
                <span className="text-[10px] text-slate-500 font-mono">10 TOPICS PROFILED</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {weaknessData?.heatmap && Object.entries(weaknessData.heatmap).map(([topic, score]) => (
                  <div key={topic} className={`p-2.5 rounded-lg border text-center ${getHeatmapColor(score)}`}>
                    <span className="text-[9px] font-bold font-mono text-slate-500 tracking-wider uppercase block">{getHeatmapLabel(score)}</span>
                    <span className="text-base font-black font-mono block my-1">{isUnverified ? 'N/A' : `${score}%`}</span>
                    <h4 className="font-bold text-[11px] text-slate-200 truncate">{topic}</h4>
                  </div>
                ))}
              </div>
            </div>

            {/* Platform breakdowns bar lists */}
            <div className="bg-[#0f172a]/40 border border-slate-800/80 rounded-xl p-5 flex flex-col">
              <h3 className="font-bold text-slate-200 text-sm tracking-wide mb-6">Platform-wise Participation</h3>
              
              <div className="space-y-4">
                {data?.platformBreakdown.map((p) => {
                  const percentageOfMax = (p.count / maxPlatformCount) * 100 || 0;
                  return (
                    <div key={p.platform} className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-slate-300">{p.platform}</span>
                        <span className="font-mono text-slate-400 font-semibold">{p.count} Attended</span>
                      </div>
                      <div className="w-full bg-slate-900/60 h-2.5 rounded-full overflow-hidden border border-slate-800/20">
                        <div 
                          className={`h-full transition-all duration-500 ${getPlatformProgressColor(p.platform)}`} 
                          style={{ width: `${percentageOfMax}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
export { AnalyticsDashboard };
