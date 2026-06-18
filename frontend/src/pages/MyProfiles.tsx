import React, { useState, useEffect } from 'react';
import { api } from '../utils/api.ts';
import { PlatformIcon } from './WeeklyPlanner.tsx';
import { CheckCircle, AlertCircle, RefreshCw, Link2, Trophy, Star } from 'lucide-react';

interface PlatformState {
  name: string;
  key: string;
  username: string;
  rating: number | null;
  rank: string | null;
  solvedCount: number | null;
  contestCount: number | null;
  isConnected: boolean;
  loading: boolean;
}

export default function MyProfiles() {
  const [platforms, setPlatforms] = useState<PlatformState[]>([
    { name: 'Codeforces', key: 'codeforces', username: '', rating: null, rank: null, solvedCount: null, contestCount: null, isConnected: false, loading: false },
    { name: 'LeetCode', key: 'leetcode', username: '', rating: null, rank: null, solvedCount: null, contestCount: null, isConnected: false, loading: false },
    { name: 'CodeChef', key: 'codechef', username: '', rating: null, rank: null, solvedCount: null, contestCount: null, isConnected: false, loading: false },
    { name: 'AtCoder', key: 'atcoder', username: '', rating: null, rank: null, solvedCount: null, contestCount: null, isConnected: false, loading: false },
    { name: 'HackerRank', key: 'hackerrank', username: '', rating: null, rank: null, solvedCount: null, contestCount: null, isConnected: false, loading: false },
    { name: 'HackerEarth', key: 'hackerearth', username: '', rating: null, rank: null, solvedCount: null, contestCount: null, isConnected: false, loading: false },
  ]);

  const [message, setMessage] = useState('');

  const loadPlatforms = async () => {
    try {
      const connected: any[] = await api.get('/profiles/platforms');
      setPlatforms(prev =>
        prev.map(p => {
          const match = connected.find(c => c.platform === p.key);
          if (match) {
            return {
              ...p,
              username: match.username,
              rating: match.rating,
              rank: match.rank,
              solvedCount: match.solved_count,
              contestCount: match.contest_count,
              isConnected: true,
              loading: false
            };
          }
          return {
            ...p,
            username: '',
            rating: null,
            rank: null,
            solvedCount: null,
            contestCount: null,
            isConnected: false,
            loading: false
          };
        })
      );
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadPlatforms();
  }, []);

  const handleConnect = async (index: number) => {
    const p = platforms[index];
    if (!p.username.trim()) return;

    setPlatforms(prev => prev.map((item, idx) => (idx === index ? { ...item, loading: true } : item)));
    setMessage('');

    try {
      const res = await api.post('/profiles/platforms', {
        platform: p.key,
        username: p.username,
      });

      setPlatforms(prev =>
        prev.map((item, idx) => {
          if (idx === index) {
            return {
              ...item,
              rating: res.details.rating,
              rank: res.details.rank,
              solvedCount: res.details.solvedCount,
              contestCount: res.details.contestCount,
              isConnected: true,
              loading: false,
            };
          }
          return item;
        })
      );
      setMessage(`Successfully linked ${p.name}!`);
    } catch (err: any) {
      setMessage(`Linking failed: ${err.message}`);
      setPlatforms(prev => prev.map((item, idx) => (idx === index ? { ...item, loading: false } : item)));
    }
  };

  const handleDisconnect = async (index: number) => {
    const p = platforms[index];
    setPlatforms(prev => prev.map((item, idx) => (idx === index ? { ...item, loading: true } : item)));
    try {
      await api.post('/profiles/platforms/disconnect', { platform: p.key });
      setPlatforms(prev =>
        prev.map((item, idx) => {
          if (idx === index) {
            return {
              ...item,
              username: '',
              rating: null,
              rank: null,
              solvedCount: null,
              contestCount: null,
              isConnected: false,
              loading: false,
            };
          }
          return item;
        })
      );
      setMessage(`Successfully disconnected ${p.name}`);
    } catch (err) {
      console.error(err);
      setPlatforms(prev => prev.map((item, idx) => (idx === index ? { ...item, loading: false } : item)));
    }
  };

  const getPlatformBadgeColor = (platform: string) => {
    switch (platform) {
      case 'codeforces': return 'bg-orange-500/10 border-orange-500/30 text-orange-400';
      case 'leetcode': return 'bg-yellow-600/10 border-yellow-500/30 text-yellow-400';
      case 'codechef': return 'bg-amber-800/10 border-amber-700/30 text-amber-500';
      case 'atcoder': return 'bg-red-600/10 border-red-500/30 text-red-400';
      case 'hackerrank': return 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400';
      case 'hackerearth': return 'bg-blue-500/10 border-blue-500/30 text-blue-400';
      default: return 'bg-slate-500/10 border-slate-500/30 text-slate-400';
    }
  };

  return (
    <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#090d16]">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <Star className="w-6 h-6 text-indigo-400" /> My Connected Profiles
        </h1>
        <p className="text-slate-400 text-xs mt-1">
          Synchronize coding usernames to pull rank status, ratings, and configure customized matching recommenders.
        </p>
      </div>

      {message && (
        <div className={`mb-6 p-3 rounded-lg border text-sm flex items-center gap-2.5 ${
          message.includes('Success') || message.includes('linked')
            ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200' 
            : 'bg-red-950/40 border-red-500/30 text-red-200'
        }`}>
          {message.includes('Success') || message.includes('linked') ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-red-400" />}
          <span>{message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {platforms.map((p, index) => (
          <div key={p.key} className="bg-[#0f172a]/60 border border-slate-800/80 rounded-2xl p-5 hover:border-slate-700/80 transition-all flex flex-col justify-between min-h-[180px]">
            
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <PlatformIcon platform={p.key} className="w-6 h-6" />
                <span className="font-bold text-slate-200 text-sm">{p.name}</span>
              </div>

              <span className={`text-[10px] px-2 py-0.5 rounded-full border font-mono font-semibold uppercase tracking-wider ${
                p.isConnected 
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
                  : 'bg-slate-800/60 border-slate-800 text-slate-500'
              }`}>
                {p.isConnected ? 'Connected' : 'Not Connected'}
              </span>
            </div>

            {p.isConnected ? (
              <div className="space-y-4">
                <div className="bg-[#090d16]/80 p-3 rounded-xl border border-slate-800/80 grid grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 font-mono block">HANDLE</span>
                    <span className="text-xs font-bold text-slate-200 truncate block mt-0.5">{p.username}</span>
                  </div>
                  
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 font-mono block">RATING</span>
                    {p.rating !== null ? (
                      <span className="text-xs font-bold text-indigo-400 flex items-center gap-0.5 mt-0.5">
                        <Trophy className="w-3.5 h-3.5 text-yellow-500 shrink-0" /> {p.rating}
                      </span>
                    ) : (
                      <span className="text-[11px] italic text-slate-500 block mt-0.5">Rating unavailable</span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 font-mono block">RANK</span>
                    {p.rank ? (
                      <span className="text-xs font-semibold text-purple-400 mt-0.5 block truncate">{p.rank}</span>
                    ) : (
                      <span className="text-[11px] italic text-slate-500 block mt-0.5">Profile not verified</span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 font-mono block">STATS</span>
                    {(p.solvedCount !== null || p.contestCount !== null) ? (
                      <span className="text-xs font-semibold text-emerald-400 mt-0.5 block truncate">
                        {p.solvedCount !== null ? `${p.solvedCount} solved` : ''}
                        {p.solvedCount !== null && p.contestCount !== null ? ' | ' : ''}
                        {p.contestCount !== null ? `${p.contestCount} contests` : ''}
                      </span>
                    ) : (
                      <span className="text-[11px] italic text-slate-500 block mt-0.5">Data not synced</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleDisconnect(index)}
                    className="text-[10px] text-red-400 hover:text-red-300 font-mono underline transition-colors"
                  >
                    Disconnect handle
                  </button>
                  <button
                    onClick={() => {
                      // Trigger connect with existing username to refresh details
                      setPlatforms(prev => prev.map((item, idx) => (idx === index ? { ...item, username: p.username } : item)));
                      handleConnect(index);
                    }}
                    className="text-[10px] text-slate-400 hover:text-indigo-400 font-mono flex items-center gap-0.5 ml-auto transition-colors"
                  >
                    <RefreshCw className={`w-3 h-3 ${p.loading && 'animate-spin'}`} />
                    Refresh
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[11px] text-slate-500">
                  Connect your {p.name} handle to start aggregating rating metadata and track participation.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter handle..."
                    value={p.username}
                    onChange={(e) =>
                      setPlatforms(prev =>
                        prev.map((item, idx) => (idx === index ? { ...item, username: e.target.value } : item))
                      )
                    }
                    className="flex-1 bg-[#090d16] border border-slate-800 focus:border-indigo-500/50 rounded-lg px-3 py-1.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none transition-colors"
                  />
                  <button
                    onClick={() => handleConnect(index)}
                    disabled={p.loading || !p.username.trim()}
                    className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    {p.loading ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                    Connect
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
export { MyProfiles };
