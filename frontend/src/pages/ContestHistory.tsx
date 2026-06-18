import React, { useState, useEffect } from 'react';
import { api } from '../utils/api.ts';
import { PlatformIcon } from './WeeklyPlanner.tsx';
import { History, Award, CheckCircle, RefreshCw, Calendar } from 'lucide-react';

interface AttendedContest {
  id: string;
  name: string;
  platform: string;
  division: string | null;
  start_time: string;
  duration_minutes: number;
  marked_at: string | null;
  attended: number;
}

export default function ContestHistory() {
  const [history, setHistory] = useState<AttendedContest[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const data = await api.get('/contests/history');
      setHistory(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleToggleAttendance = async (id: string, currentAttended: boolean) => {
    try {
      const nextStatus = !currentAttended;
      await api.post(`/contests/${id}/attend`, { attended: nextStatus });
      setHistory(prev => prev.map(c => 
        c.id === id 
          ? { ...c, attended: nextStatus ? 1 : 0, marked_at: nextStatus ? new Date().toISOString() : null } 
          : c
      ));
    } catch (err) {
      console.error(err);
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#090d16]">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <History className="w-6 h-6 text-indigo-400" /> Contest Participation History
        </h1>
        <p className="text-slate-400 text-xs mt-1">
          Review all past coding contests and track your participation history. Status updates automatically feed into attendance analytics.
        </p>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-500 font-mono">LOADING_HISTORY_TIMELINES...</p>
        </div>
      ) : (
        <div className="bg-[#0f172a]/30 border border-slate-800/80 rounded-xl overflow-hidden">
          {history.length === 0 ? (
            <div className="py-20 text-center max-w-sm mx-auto flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-300 text-sm">No History Records Found</h3>
                <p className="text-slate-500 text-xs mt-1 leading-normal font-sans">
                  Past contests will be listed here. You can mark them as attended or missed to track your streak!
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/80 bg-[#0f172a]/60 text-slate-400 font-mono text-[10px] uppercase tracking-wider">
                    <th className="py-3.5 px-4 font-semibold">Contest Name</th>
                    <th className="py-3.5 px-4 font-semibold">Platform</th>
                    <th className="py-3.5 px-4 font-semibold">Division</th>
                    <th className="py-3.5 px-4 font-semibold">Contest Date</th>
                    <th className="py-3.5 px-4 font-semibold">Duration</th>
                    <th className="py-3.5 px-4 font-semibold">Participation Status</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40 text-xs">
                  {history.map((c) => {
                    const isAttended = c.attended === 1;
                    return (
                      <tr key={c.id} className="hover:bg-[#1e293b]/10 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-slate-200">
                          {c.name}
                        </td>
                        <td className="py-3.5 px-4 text-slate-300">
                          <div className="flex items-center gap-1.5">
                            <PlatformIcon platform={c.platform} className="w-4 h-4" />
                            <span>{c.platform}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-indigo-400 font-mono">{c.division || 'Open'}</td>
                        <td className="py-3.5 px-4 text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-slate-600" />
                            {formatDate(c.start_time)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-400">{c.duration_minutes} Minutes</td>
                        <td className="py-3.5 px-4">
                          {isAttended ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 uppercase tracking-wider">
                              Attended
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-400 uppercase tracking-wider">
                              Missed
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => handleToggleAttendance(c.id, isAttended)}
                            className={`text-[10px] font-semibold px-2.5 py-1.5 rounded-lg border transition-all ${
                              isAttended
                                ? 'bg-transparent border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                                : 'bg-indigo-600/20 border-indigo-500/30 text-indigo-400 hover:bg-indigo-600/30 hover:border-indigo-500/50'
                            }`}
                          >
                            {isAttended ? 'Mark Missed' : 'Mark Attended'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
export { ContestHistory };
