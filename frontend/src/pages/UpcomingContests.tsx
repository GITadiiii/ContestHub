import React, { useState, useEffect } from 'react';
import { api } from '../utils/api.ts';
import { PlatformIcon } from './WeeklyPlanner.tsx';
import { 
  Search, Filter, Calendar, Clock, ExternalLink, X, 
  CheckCircle, Plus, BellRing, RefreshCw, CalendarPlus
} from 'lucide-react';

interface Contest {
  id: string;
  name: string;
  platform: string;
  division: string | null;
  start_time: string;
  duration_minutes: number;
  registration_url: string;
  rules: string | null;
  description: string | null;
  attended: number;
}

export default function UpcomingContests({ initialSearch = '' }: { initialSearch?: string }) {
  const [contests, setContests] = useState<Contest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [platform, setPlatform] = useState('All');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [selectedContest, setSelectedContest] = useState<Contest | null>(null);
  
  // Reminder configurations within modal
  const [reminderPref, setReminderPref] = useState({
    minutes_before: 60,
    browser: true,
    email: true,
    in_app: true
  });
  const [reminderSaved, setReminderSaved] = useState(false);

  const fetchContests = async () => {
    setLoading(true);
    try {
      // Build API query parameters
      let query = '';
      if (platform !== 'All') query += `&platform=${encodeURIComponent(platform)}`;
      if (search) query += `&search=${encodeURIComponent(search)}`;
      
      const now = new Date();
      if (dateFilter === 'today') {
        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);
        query += `&from=${now.toISOString()}&to=${endOfToday.toISOString()}`;
      } else if (dateFilter === 'week') {
        const endOfWeek = new Date();
        endOfWeek.setDate(now.getDate() + 7);
        query += `&from=${now.toISOString()}&to=${endOfWeek.toISOString()}`;
      } else if (dateFilter === 'month') {
        const endOfMonth = new Date();
        endOfMonth.setDate(now.getDate() + 30);
        query += `&from=${now.toISOString()}&to=${endOfMonth.toISOString()}`;
      } else {
        query += `&from=${now.toISOString()}`;
      }

      const data = await api.get(`/contests?${query.slice(1)}`);
      const filtered = data.filter((c: Contest) => {
        const startTime = new Date(c.start_time).getTime();
        const endTime = startTime + c.duration_minutes * 60 * 1000;
        return startTime > Date.now() && endTime >= Date.now();
      });
      setContests(filtered);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContests();
  }, [platform, dateFilter]);

  const handleSearchKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      fetchContests();
    }
  };

  const handleMarkAttended = async (c: Contest) => {
    try {
      const nextAttended = c.attended === 1 ? 0 : 1;
      await api.post(`/contests/${c.id}/attend`, { attended: nextAttended });
      
      // Update local array
      setContests(prev => prev.map(item => item.id === c.id ? { ...item, attended: nextAttended } : item));
      if (selectedContest?.id === c.id) {
        setSelectedContest(prev => prev ? { ...prev, attended: nextAttended } : null);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSetReminder = async () => {
    if (!selectedContest) return;
    try {
      await api.post('/reminders/preferences', {
        preferences: [{
          minutes_before: reminderPref.minutes_before,
          channel_browser: reminderPref.browser ? 1 : 0,
          channel_email: reminderPref.email ? 1 : 0,
          channel_in_app: reminderPref.in_app ? 1 : 0
        }]
      });
      setReminderSaved(true);
      setTimeout(() => setReminderSaved(false), 3000);
    } catch (err) {
      console.error('Error setting reminder:', err);
    }
  };

  // Time utilities
  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getCountdown = (dateStr: string) => {
    const diff = new Date(dateStr).getTime() - new Date().getTime();
    if (diff <= 0) return 'Started';
    const hours = Math.floor(diff / (60 * 60 * 1000));
    const mins = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
    if (hours > 24) {
      return `${Math.floor(hours / 24)}d ${hours % 24}h`;
    }
    return `${hours}h ${mins}m`;
  };

  // Google Calendar Integration
  const getGoogleCalendarUrl = (c: Contest) => {
    const start = new Date(c.start_time);
    const end = new Date(start.getTime() + c.duration_minutes * 60 * 1000);
    const format = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('[' + c.platform + '] ' + c.name)}&dates=${format(start)}/${format(end)}&details=${encodeURIComponent('Registration URL: ' + (c.registration_url || ''))}&sf=true&output=xml`;
  };

  const platforms = ['All', 'Codeforces', 'LeetCode', 'CodeChef', 'AtCoder', 'HackerRank', 'HackerEarth'];

  return (
    <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#090d16] relative">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <Calendar className="w-6 h-6 text-indigo-400" /> Upcoming Contests Catalog
        </h1>
        <p className="text-slate-400 text-xs mt-1">
          Explore and query the full directory of aggregated contests. Click any row to configure reminders or export to calendars.
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between mb-6 bg-[#0f172a]/40 border border-slate-800 p-4 rounded-xl">
        <div className="flex flex-1 flex-wrap gap-3 items-center">
          {/* Search box */}
          <div className="relative flex-1 min-w-[200px]">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Search contest name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyPress}
              className="w-full bg-[#090d16] border border-slate-800 focus:border-indigo-500/60 rounded-lg py-1.5 pl-9 pr-4 text-xs text-slate-100 placeholder-slate-500 focus:outline-none transition-colors"
            />
          </div>

          {/* Platform dropdown */}
          <div className="flex items-center gap-1 bg-[#090d16] border border-slate-800 px-3 py-1.5 rounded-lg">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="bg-transparent text-xs text-slate-300 focus:outline-none cursor-pointer"
            >
              {platforms.map(p => <option key={p} value={p}>{p} Platform</option>)}
            </select>
          </div>

          {/* Date quick filter */}
          <div className="flex items-center gap-1 bg-[#090d16] border border-slate-800 px-3 py-1.5 rounded-lg">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={dateFilter}
              onChange={(e: any) => setDateFilter(e.target.value)}
              className="bg-transparent text-xs text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="all">All Dates</option>
              <option value="today">Today Only</option>
              <option value="week">Next 7 Days</option>
              <option value="month">Next 30 Days</option>
            </select>
          </div>
        </div>

        <button
          onClick={fetchContests}
          className="bg-indigo-600 hover:bg-indigo-500 text-xs text-white font-semibold px-4 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all shadow-md hover:shadow-indigo-500/10 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Filter Queries
        </button>
      </div>

      {/* Table view */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-500 font-mono">FETCHING_CONTEST_DIRECTORY...</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-[#0f172a]/30 border border-slate-800/80 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 bg-[#0f172a]/60 text-slate-400 font-mono text-[10px] uppercase tracking-wider">
                <th className="py-3.5 px-4 font-semibold">Contest Name</th>
                <th className="py-3.5 px-4 font-semibold">Platform</th>
                <th className="py-3.5 px-4 font-semibold">Division</th>
                <th className="py-3.5 px-4 font-semibold">Start Date</th>
                <th className="py-3.5 px-4 font-semibold">Start Time</th>
                <th className="py-3.5 px-4 font-semibold">Duration</th>
                <th className="py-3.5 px-4 font-semibold">Countdown</th>
                <th className="py-3.5 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40 text-xs">
              {contests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 font-mono italic">
                    No upcoming contests match the selected filter.
                  </td>
                </tr>
              ) : (
                contests.map((c) => (
                  <tr 
                    key={c.id} 
                    onClick={() => setSelectedContest(c)}
                    className="hover:bg-[#1e293b]/20 cursor-pointer transition-colors group"
                  >
                    <td className="py-3 px-4 font-bold text-slate-200 group-hover:text-indigo-400 max-w-xs truncate">
                      {c.name}
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <PlatformIcon platform={c.platform} className="w-4.5 h-4.5 shrink-0" />
                        <span>{c.platform}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-indigo-400 font-mono">{c.division || 'Open'}</td>
                    <td className="py-3 px-4 text-slate-400">{formatDate(c.start_time)}</td>
                    <td className="py-3 px-4 text-slate-400 font-mono">{formatTime(c.start_time)}</td>
                    <td className="py-3 px-4 text-slate-400">{c.duration_minutes} Mins</td>
                    <td className="py-3 px-4 font-mono font-medium text-slate-300">
                      <span className="text-indigo-400">{getCountdown(c.start_time)}</span>
                    </td>
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => handleMarkAttended(c)}
                        className={`text-[10px] font-semibold px-2.5 py-1.5 rounded-lg border transition-all ${
                          c.attended === 1
                            ? 'bg-emerald-950/20 border-emerald-500/50 text-emerald-400 glow-green'
                            : 'bg-transparent border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        {c.attended === 1 ? 'Attended' : 'Track'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Contest Details Modal */}
      {selectedContest && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-card border border-slate-800 rounded-2xl shadow-2xl p-6 relative">
            <button 
              onClick={() => setSelectedContest(null)}
              className="absolute top-4 right-4 text-slate-500 hover:text-slate-300 p-1 rounded-lg hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-3.5 mb-5 pr-8">
              <PlatformIcon platform={selectedContest.platform} className="w-8 h-8 rounded-lg" />
              <div>
                <h3 className="text-base font-extrabold text-white leading-normal pr-4">
                  {selectedContest.name}
                </h3>
                <p className="text-[11px] text-slate-500 font-mono font-semibold uppercase mt-0.5">
                  PLATFORM: {selectedContest.platform} | DIVISION: {selectedContest.division || 'Open'}
                </p>
              </div>
            </div>

            {/* Contest parameters */}
            <div className="grid grid-cols-2 gap-4 bg-[#090d16] border border-slate-800/80 p-3.5 rounded-xl mb-5 text-xs">
              <div>
                <span className="text-slate-500 block font-mono text-[10px]">START TIME</span>
                <span className="text-slate-200 font-medium">{formatDate(selectedContest.start_time)} at {formatTime(selectedContest.start_time)}</span>
              </div>
              <div>
                <span className="text-slate-500 block font-mono text-[10px]">DURATION</span>
                <span className="text-slate-200 font-medium">{selectedContest.duration_minutes} Minutes</span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500 block font-mono text-[10px]">COUNTDOWN TO START</span>
                <span className="text-indigo-400 font-bold font-mono text-sm">{getCountdown(selectedContest.start_time)}</span>
              </div>
            </div>

            {/* Rules / Description details */}
            <div className="mb-5">
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono mb-2">Rules & Guidelines</h4>
              <p className="text-xs text-slate-400 leading-relaxed max-h-32 overflow-y-auto bg-slate-900/40 p-3 rounded-lg border border-slate-800/40">
                {selectedContest.rules || selectedContest.description || 'This contest follows standard platform regulations. Ensure you register at least 5 minutes before kickoff using the official registration link.'}
              </p>
            </div>

            {/* Reminder Prefs Panel */}
            <div className="p-4 rounded-xl bg-indigo-950/10 border border-indigo-500/20 mb-6">
              <h4 className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider font-mono flex items-center gap-1.5 mb-3">
                <BellRing className="w-3.5 h-3.5" /> Configure Reminders
              </h4>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <select
                  value={reminderPref.minutes_before}
                  onChange={(e) => setReminderPref(prev => ({ ...prev, minutes_before: parseInt(e.target.value) }))}
                  className="bg-slate-950 border border-slate-800 text-slate-300 text-xs px-2 py-1 rounded-lg"
                >
                  <option value={1440}>24 Hours Before</option>
                  <option value={60}>1 Hour Before</option>
                  <option value={15}>15 Minutes Before</option>
                  <option value={5}>5 Minutes Before</option>
                </select>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1 text-slate-400 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reminderPref.browser}
                      onChange={(e) => setReminderPref(prev => ({ ...prev, browser: e.target.checked }))}
                      className="accent-indigo-600 rounded"
                    />
                    Push
                  </label>
                  <label className="flex items-center gap-1 text-slate-400 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reminderPref.email}
                      onChange={(e) => setReminderPref(prev => ({ ...prev, email: e.target.checked }))}
                      className="accent-indigo-600 rounded"
                    />
                    Email
                  </label>
                  <label className="flex items-center gap-1 text-slate-400 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reminderPref.in_app}
                      onChange={(e) => setReminderPref(prev => ({ ...prev, in_app: e.target.checked }))}
                      className="accent-indigo-600 rounded"
                    />
                    In-App
                  </label>
                </div>

                <button
                  onClick={handleSetReminder}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-[11px] px-3 py-1 rounded-lg transition-colors ml-auto shadow-md"
                >
                  Save Alert
                </button>
              </div>
              {reminderSaved && (
                <p className="text-[10px] text-emerald-400 font-mono mt-2">✓ Reminder schedule stored successfully.</p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => handleMarkAttended(selectedContest)}
                className={`flex-1 text-xs font-semibold py-2 rounded-lg border transition-all ${
                  selectedContest.attended === 1
                    ? 'bg-emerald-950/20 border-emerald-500/50 text-emerald-400 glow-green'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white border-transparent shadow-lg shadow-indigo-500/10'
                }`}
              >
                {selectedContest.attended === 1 ? '✓ Marked Attending' : 'Mark Attending'}
              </button>

              <a
                href={getGoogleCalendarUrl(selectedContest)}
                target="_blank"
                rel="noreferrer"
                className="bg-[#0c1322] hover:bg-slate-800 border border-slate-800 text-xs font-semibold px-4 py-2 rounded-lg text-slate-300 flex items-center gap-1 transition-colors"
              >
                <CalendarPlus className="w-4 h-4 text-blue-400" /> Google Calendar
              </a>

              {selectedContest.registration_url && (
                <a
                  href={selectedContest.registration_url}
                  target="_blank"
                  rel="noreferrer"
                  className="bg-slate-800 hover:bg-slate-700 text-xs font-semibold px-4 py-2 rounded-lg text-slate-100 flex items-center gap-1 transition-colors"
                >
                  Register <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
export { UpcomingContests };
