import React, { useState, useEffect } from 'react';
import { api } from '../utils/api.ts';
import { 
  CheckSquare, Square, CalendarRange, Clock, ExternalLink, 
  RefreshCw, CheckCircle, Download, CalendarPlus
} from 'lucide-react';

// Platform icons
export function PlatformIcon({ platform, className = 'w-5 h-5' }: { platform: string; className?: string }) {
  const plat = platform.toLowerCase();
  if (plat.includes('codeforces')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor" style={{ color: '#FF4500' }}>
        <rect x="2" y="10" width="4" height="12" rx="1" />
        <rect x="8" y="5" width="4" height="17" rx="1" />
        <rect x="14" y="2" width="4" height="20" rx="1" />
      </svg>
    );
  }
  if (plat.includes('leetcode')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor" style={{ color: '#FFA116' }}>
        <path d="M13.483 0a1.374 1.374 0 0 0-.961.411L7.11 5.827a1.37 1.37 0 0 0-.005 1.936l1.9 1.9a1.386 1.386 0 0 0 1.936 0l4.38-4.38a.692.692 0 0 1 .976 0l1.898 1.898a.692.692 0 0 1 0 .975l-4.38 4.38a1.383 1.383 0 0 0 0 1.936l.02.02a1.386 1.386 0 0 0 1.93 0l4.388-4.387a1.378 1.378 0 0 0 0-1.936l-1.9-1.9a1.378 1.378 0 0 0-.961-.411z" />
        <path d="M9.837 14.138a1.375 1.375 0 0 0-.967-.414H3.5a1.38 1.38 0 0 0-1.38 1.38v5.38a1.38 1.38 0 0 0 1.38 1.38h5.38a1.38 1.38 0 0 0 1.38-1.38v-5.38a1.38 1.38 0 0 0-.406-.966z" />
      </svg>
    );
  }
  // CodeChef Starters
  if (plat.includes('codechef')) {
    return (
      <span className={`${className} bg-amber-700/20 text-amber-500 rounded-lg flex items-center justify-center font-bold text-[10px] border border-amber-600/30`}>
        CC
      </span>
    );
  }
  // AtCoder
  if (plat.includes('atcoder')) {
    return (
      <span className={`${className} bg-red-600/20 text-red-400 rounded-lg flex items-center justify-center font-bold text-[10px] border border-red-500/30`}>
        AC
      </span>
    );
  }
  // HackerRank / HackerEarth
  return (
    <span className={`${className} bg-indigo-600/20 text-indigo-400 rounded-lg flex items-center justify-center font-bold text-[10px] border border-indigo-500/30`}>
      {platform.slice(0, 2).toUpperCase()}
    </span>
  );
}

// Countdown timer component
function CountdownTimer({ startTime }: { startTime: string }) {
  const [timeLeft, setTimeLeft] = useState('');

  useEffect(() => {
    function updateTimer() {
      const diffMs = new Date(startTime).getTime() - new Date().getTime();
      if (diffMs <= 0) {
        setTimeLeft('Started');
        return;
      }

      const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
      const hours = Math.floor((diffMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
      const mins = Math.floor((diffMs % (60 * 60 * 1000)) / (60 * 1000));
      const secs = Math.floor((diffMs % (60 * 1000)) / 1000);

      let str = '';
      if (days > 0) str += `${days}d `;
      if (hours > 0 || days > 0) str += `${hours}h `;
      str += `${mins}m ${secs}s`;
      setTimeLeft(str);
    }

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [startTime]);

  return (
    <div className="flex items-center gap-1 text-[10px] text-indigo-400 font-mono font-medium mt-1 bg-indigo-950/20 border border-indigo-500/20 px-2 py-0.5 rounded-full w-fit">
      <Clock className="w-3 h-3 shrink-0" />
      <span>Starts in: {timeLeft}</span>
    </div>
  );
}

export default function WeeklyPlanner() {
  const [planner, setPlanner] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);
  const [platformFilter, setPlatformFilter] = useState('All');
  const [syncing, setSyncing] = useState(false);
  const [currentMonday, setCurrentMonday] = useState<Date>(new Date());

  const fetchPlannerData = async () => {
    setLoading(true);
    try {
      const today = new Date();
      // Monday of current week
      const currentDay = today.getDay();
      const diff = today.getDate() - currentDay + (currentDay === 0 ? -6 : 1);
      const monday = new Date(today.setDate(diff));
      monday.setHours(0, 0, 0, 0);
      
      setCurrentMonday(monday);

      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);

      const data = await api.get(`/contests/weekly?from=${monday.toISOString()}&to=${sunday.toISOString()}`);
      
      const plannerData: Record<string, any[]> = {
        Monday: [],
        Tuesday: [],
        Wednesday: [],
        Thursday: [],
        Friday: [],
        Saturday: [],
        Sunday: []
      };

      data.forEach((c: any) => {
        const date = new Date(c.start_time);
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const dayName = days[date.getDay()];
        if (plannerData[dayName]) {
          plannerData[dayName].push(c);
        }
      });

      setPlanner(plannerData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlannerData();
  }, []);

  const handleAttendToggle = async (contestId: string, currentStatus: boolean, dayName: string) => {
    try {
      const nextStatus = !currentStatus;
      await api.post(`/contests/${contestId}/attend`, { attended: nextStatus });
      
      // Update local state directly
      setPlanner(prev => ({
        ...prev,
        [dayName]: prev[dayName].map(c => 
          c.id === contestId ? { ...c, attended: nextStatus ? 1 : 0 } : c
        )
      }));
    } catch (err) {
      console.error('Error toggling attendance:', err);
    }
  };

  const handleSyncData = async () => {
    setSyncing(true);
    try {
      await api.post('/contests/sync');
      await fetchPlannerData();
    } catch (err) {
      console.error(err);
    } finally {
      setSyncing(false);
    }
  };

  const handleAddAllToCalendar = () => {
    // Triggers download of the full upcoming ICS
    window.open('/api/calendar/ics', '_blank');
  };

  const filterContests = (contests: any[]) => {
    const now = new Date().getTime();
    const active = contests.filter(c => {
      const startTime = new Date(c.start_time).getTime();
      const endTime = startTime + c.duration_minutes * 60 * 1000;
      if (endTime < now) return false;
      if (startTime <= now) return false;
      return true;
    });
    if (platformFilter === 'All') return active;
    return active.filter(c => c.platform.toLowerCase() === platformFilter.toLowerCase());
  };

  const daysOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const platforms = ['All', 'Codeforces', 'LeetCode', 'CodeChef', 'AtCoder', 'HackerRank', 'HackerEarth'];

  const getDayDateLabel = (dayName: string) => {
    const daysOffset: Record<string, number> = {
      Monday: 0,
      Tuesday: 1,
      Wednesday: 2,
      Thursday: 3,
      Friday: 4,
      Saturday: 5,
      Sunday: 6
    };
    const offset = daysOffset[dayName] || 0;
    const targetDate = new Date(currentMonday);
    targetDate.setDate(currentMonday.getDate() + offset);
    return targetDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#090d16]">
      {/* Header controls bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <CalendarRange className="w-6 h-6 text-indigo-400" /> Weekly Contest Planner
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Track and check off upcoming contests for the current week (Monday – Sunday).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Platform filter */}
          <div className="flex gap-1 bg-[#0f172a] p-1 rounded-lg border border-slate-800">
            {platforms.slice(0, 4).map(p => (
              <button
                key={p}
                onClick={() => setPlatformFilter(p)}
                className={`text-[10px] font-semibold px-2.5 py-1.5 rounded-md transition-colors ${
                  platformFilter === p 
                    ? 'bg-indigo-600 text-white shadow-md' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            onClick={handleAddAllToCalendar}
            className="bg-[#0f172a] hover:bg-[#1e293b] border border-slate-800 hover:border-slate-700 text-xs text-slate-300 font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors"
            title="Download all weekly contests as .ICS file"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Add Week to Calendar
          </button>

          <button
            onClick={handleSyncData}
            disabled={syncing}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs text-white font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors shadow-lg hover:shadow-indigo-500/20"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing && 'animate-spin'}`} />
            {syncing ? 'Syncing...' : 'Sync Contests'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-500 font-mono">LOADING_WEEKLY_CALENDAR...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {daysOrder.map(day => {
            const dayContests = filterContests(planner[day] || []);
            return (
              <div key={day} className="flex flex-col bg-[#0f172a]/40 border border-slate-800/80 rounded-xl overflow-hidden min-h-[300px]">
                {/* Day Header Banner */}
                <div className="px-4 py-3 bg-[#0f172a] border-b border-slate-800/80 flex justify-between items-center">
                  <h3 className="font-bold text-slate-200 text-sm tracking-wide flex items-center gap-1.5">
                    <span>{day}</span>
                    <span className="text-[10px] text-slate-500 font-mono font-medium">({getDayDateLabel(day)})</span>
                  </h3>
                  <span className="text-[10px] text-slate-500 font-mono font-bold uppercase">
                    {dayContests.length} {dayContests.length === 1 ? 'Contest' : 'Contests'}
                  </span>
                </div>

                {/* Contests List */}
                <div className="flex-1 p-3 space-y-3 overflow-y-auto">
                  {dayContests.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-center p-4">
                      <p className="text-xs text-slate-600 font-mono italic">No Upcoming Contest</p>
                    </div>
                  ) : (
                    dayContests.map((c) => {
                      const isAttended = c.attended === 1;
                      const startTimeFormatted = new Date(c.start_time).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                      });
                      
                      return (
                        <div 
                          key={c.id} 
                          className={`p-3.5 rounded-lg border transition-all relative flex flex-col justify-between gap-3 ${
                            isAttended 
                              ? 'bg-emerald-950/20 border-emerald-500/50 glow-green' 
                              : 'bg-[#0f172a]/90 border-slate-800/80 hover:border-slate-700'
                          }`}
                        >
                          <div>
                            {/* Title & Platform logo */}
                            <div className="flex items-start justify-between gap-2.5">
                              <h4 className="font-bold text-slate-100 text-xs leading-snug line-clamp-2">
                                {c.name}
                              </h4>
                              <PlatformIcon platform={c.platform} className="w-5 h-5 shrink-0" />
                            </div>

                            {/* Contest Meta information */}
                            <div className="mt-2 space-y-1 text-[11px] text-slate-400">
                              <p className="flex items-center gap-1.5">
                                <span className="font-semibold text-slate-500">Platform:</span> 
                                <span className="text-slate-300">{c.platform}</span>
                              </p>
                              {c.division && (
                                <p className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-500">Division:</span> 
                                  <span className="text-indigo-400/90 font-mono">{c.division}</span>
                                </p>
                              )}
                              <p className="flex items-center gap-1.5">
                                <span className="font-semibold text-slate-500">Starts:</span> 
                                <span className="text-slate-300 font-mono">{new Date(c.start_time).toLocaleDateString([], { month: 'short', day: 'numeric' })} at {startTimeFormatted}</span>
                              </p>
                              <p className="flex items-center gap-1.5">
                                <span className="font-semibold text-slate-500">Duration:</span> 
                                <span className="text-slate-300">{Math.round(c.duration_minutes)} Minutes</span>
                              </p>
                            </div>

                            {/* Countdown */}
                            {new Date(c.start_time).getTime() > new Date().getTime() && (
                              <CountdownTimer startTime={c.start_time} />
                            )}
                          </div>

                          {/* Attendance Checkbox & Register Link */}
                          <div className="flex items-center justify-between pt-2.5 border-t border-slate-800/60 mt-1">
                            <button
                              onClick={() => handleAttendToggle(c.id, isAttended, day)}
                              className={`flex items-center gap-1.5 text-[10px] font-semibold transition-colors ${
                                isAttended ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-400'
                              }`}
                            >
                              {isAttended ? (
                                <>
                                  <CheckCircle className="w-4 h-4 text-emerald-400 checkbox-glow shrink-0" />
                                  <span>Attended</span>
                                </>
                              ) : (
                                <>
                                  <Square className="w-4 h-4 text-slate-600 shrink-0" />
                                  <span>Mark Attended</span>
                                </>
                              )}
                            </button>

                            {c.registration_url && (
                              <a
                                href={c.registration_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-semibold"
                              >
                                Register <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
export { WeeklyPlanner };
