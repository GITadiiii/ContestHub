import React, { useState, useEffect } from 'react';
import { api } from '../utils/api.ts';
import { ArrowRight, Link2, CheckCircle, AlertCircle, RefreshCw, Trophy } from 'lucide-react';

interface OnboardingProps {
  onOnboardingComplete: () => void;
}

interface PlatformState {
  name: string;
  key: string;
  username: string;
  rating: number | null;
  rank: string | null;
  isConnected: boolean;
  loading: boolean;
}

export default function Onboarding({ onOnboardingComplete }: OnboardingProps) {
  const [platforms, setPlatforms] = useState<PlatformState[]>([
    { name: 'Codeforces', key: 'codeforces', username: '', rating: null, rank: null, isConnected: false, loading: false },
    { name: 'LeetCode', key: 'leetcode', username: '', rating: null, rank: null, isConnected: false, loading: false },
    { name: 'CodeChef', key: 'codechef', username: '', rating: null, rank: null, isConnected: false, loading: false },
    { name: 'AtCoder', key: 'atcoder', username: '', rating: null, rank: null, isConnected: false, loading: false },
    { name: 'HackerRank', key: 'hackerrank', username: '', rating: null, rank: null, isConnected: false, loading: false },
    { name: 'HackerEarth', key: 'hackerearth', username: '', rating: null, rank: null, isConnected: false, loading: false },
  ]);

  const [message, setMessage] = useState('');
  const [hasAtLeastOneConnection, setHasAtLeastOneConnection] = useState(false);

  useEffect(() => {
    // Check if user has already connected platforms
    async function loadPlatforms() {
      try {
        const connected: any[] = await api.get('/profiles/platforms');
        if (connected.length > 0) {
          setHasAtLeastOneConnection(true);
          setPlatforms(prev =>
            prev.map(p => {
              const match = connected.find(c => c.platform === p.key);
              if (match) {
                return {
                  ...p,
                  username: match.username,
                  rating: match.rating,
                  rank: match.rank,
                  isConnected: true,
                };
              }
              return p;
            })
          );
        }
      } catch (err) {
        console.error('Error fetching connected platforms:', err);
      }
    }
    loadPlatforms();
  }, []);

  const handleConnect = async (index: number) => {
    const p = platforms[index];
    if (!p.username.trim()) return;

    // Toggle loading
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
              isConnected: true,
              loading: false,
            };
          }
          return item;
        })
      );
      setHasAtLeastOneConnection(true);
      setMessage(`Successfully connected ${p.name}!`);
    } catch (err: any) {
      setMessage(`Connection failed: ${err.message || 'Unknown error'}`);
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
              isConnected: false,
              loading: false,
            };
          }
          return item;
        })
      );
      // Re-evaluate if there's at least one left
      setPlatforms(current => {
        const anyConnected = current.some(item => item.isConnected);
        setHasAtLeastOneConnection(anyConnected);
        return current;
      });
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
    <div className="min-h-screen bg-[#090d16] py-12 px-4 relative overflow-y-auto flex items-center justify-center">
      {/* Glow Circles */}
      <div className="absolute top-10 left-10 w-80 h-80 bg-indigo-600/10 rounded-full blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-purple-600/10 rounded-full blur-[100px] pointer-events-none"></div>

      <div className="w-full max-w-3xl glass-card rounded-2xl p-8 border border-slate-800/80 relative z-10">
        <div className="text-center max-w-xl mx-auto mb-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-white mb-2 font-sans">
            Connect Your Coding Profiles
          </h1>
          <p className="text-sm text-slate-400">
            ContestHub aggregates rankings and matches contest recommendations based on your skillset. Link at least one handle to unlock the dashboard.
          </p>
        </div>

        {message && (
          <div className={`mb-6 p-3 rounded-lg border text-sm flex items-center gap-2.5 ${
            message.includes('Success') 
              ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200' 
              : 'bg-red-950/40 border-red-500/30 text-red-200'
          }`}>
            {message.includes('Success') ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-red-400" />}
            <span>{message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          {platforms.map((p, index) => (
            <div key={p.key} className="p-4 rounded-xl bg-[#0e1626]/80 border border-slate-800/70 hover:border-slate-700/80 transition-all flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3.5">
                <span className={`text-xs px-2.5 py-1 rounded-full border font-mono font-semibold uppercase tracking-wider ${getPlatformBadgeColor(p.key)}`}>
                  {p.name}
                </span>
                
                {p.isConnected && (
                  <span className="flex items-center gap-1 text-[10px] text-emerald-400 font-mono font-semibold">
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" /> CONNECTED
                  </span>
                )}
              </div>

              {!p.isConnected ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={`${p.name} Username`}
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
                    className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    {p.loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                    Connect
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-[#090d16] p-2 rounded-lg border border-slate-800/80">
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-500 font-mono">HANDLE</p>
                      <p className="text-xs font-semibold text-slate-200 truncate mt-0.5">{p.username}</p>
                    </div>
                    <div className="text-right min-w-0">
                      <p className="text-[10px] text-slate-500 font-mono">RATING</p>
                      {p.rating !== null ? (
                        <p className="text-xs font-bold text-indigo-400 flex items-center justify-end gap-1 mt-0.5">
                          <Trophy className="w-3.5 h-3.5 text-yellow-500 shrink-0" /> {p.rating}
                        </p>
                      ) : (
                        <p className="text-[11px] italic text-slate-500 mt-0.5">Rating unavailable</p>
                      )}
                    </div>
                    <div className="text-right min-w-0 pl-3">
                      <p className="text-[10px] text-slate-500 font-mono">RANK</p>
                      {p.rank ? (
                        <p className="text-xs font-semibold text-purple-400 mt-0.5 truncate">{p.rank}</p>
                      ) : (
                        <p className="text-[11px] italic text-slate-500 mt-0.5">Profile not verified</p>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDisconnect(index)}
                    className="text-[10px] text-red-400 hover:text-red-300 font-mono transition-colors self-start underline"
                  >
                    Disconnect handle
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-between items-center pt-4 border-t border-slate-800/80">
          <p className="text-xs text-slate-500">
            You can modify, add, or unlink these profiles later in Settings.
          </p>
          <button
            onClick={onOnboardingComplete}
            disabled={!hasAtLeastOneConnection}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white px-5 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition-colors shadow-lg hover:shadow-indigo-500/20"
          >
            Go to Dashboard
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
