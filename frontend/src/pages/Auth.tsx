import React, { useState } from 'react';
import { api, setToken, setUser } from '../utils/api.ts';
import { Code, Key, Mail, User, ShieldAlert, Award } from 'lucide-react';

interface AuthProps {
  onLoginSuccess: (user: any) => void;
}

export default function Auth({ onLoginSuccess }: AuthProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      if (mode === 'login') {
        const data = await api.post('/auth/login', { email, password });
        setToken(data.token);
        setUser(data.user);
        onLoginSuccess(data.user);
      } else if (mode === 'signup') {
        const data = await api.post('/auth/register', { email, password, name });
        setToken(data.token);
        setUser(data.user);
        onLoginSuccess(data.user);
      } else {
        await api.post('/auth/forgot-password', { email });
        setSuccessMsg('A password reset link has been simulated in logs.');
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred during authentication.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = () => {
    setError('');
    setLoading(true);
    // Simulating Google Auth
    setTimeout(() => {
      const mockUser = {
        id: 'google-oauth-id-123',
        email: email || 'coder@gmail.com',
        name: 'Google Coder',
        avatar_url: 'https://api.dicebear.com/7.x/bottts/svg?seed=google'
      };
      setToken('mock_google_jwt_token_xyz');
      setUser(mockUser);
      onLoginSuccess(mockUser);
      setLoading(false);
    }, 1200);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#090d16] px-4 relative overflow-hidden">
      {/* Background Gradients */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[120px] pointer-events-none"></div>

      <div className="w-full max-w-md glass-card rounded-2xl p-8 border border-slate-800/80 relative z-10">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center mb-3 text-indigo-400">
            <Code className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold font-sans tracking-tight text-white flex items-center gap-1">
            Contest<span className="text-indigo-400">Hub</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1 text-center font-mono">
            {mode === 'login' && 'DEVELOPER_SESSION_SIGNIN'}
            {mode === 'signup' && 'CREATE_DEVELOPER_PROFILE'}
            {mode === 'forgot' && 'RESET_CREDENTIALS'}
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3 rounded-lg bg-red-950/40 border border-red-500/30 text-red-200 text-sm flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-5 p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 text-sm flex items-start gap-2.5">
            <Award className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 font-mono">Display Name</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500">
                  <User className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tourist"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#0d1321]/80 border border-slate-800 rounded-lg py-2.5 pl-9 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 font-mono">Email Address</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500">
                <Mail className="w-4 h-4" />
              </span>
              <input
                type="email"
                required
                placeholder="developer@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#0d1321]/80 border border-slate-800 rounded-lg py-2.5 pl-9 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider font-mono">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors font-mono"
                  >
                    Forgot?
                  </button>
                )}
              </div>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500">
                  <Key className="w-4 h-4" />
                </span>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#0d1321]/80 border border-slate-800 rounded-lg py-2.5 pl-9 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition-colors shadow-lg hover:shadow-indigo-500/20 font-sans tracking-wide mt-2"
          >
            {loading ? 'Executing...' : mode === 'login' ? 'Login Session' : mode === 'signup' ? 'Create Account' : 'Request Reset Link'}
          </button>
        </form>

        {mode !== 'forgot' && (
          <>
            <div className="relative flex py-5 items-center">
              <div className="flex-grow border-t border-slate-800"></div>
              <span className="flex-shrink mx-4 text-slate-500 text-xs font-mono">OR</span>
              <div className="flex-grow border-t border-slate-800"></div>
            </div>

            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full bg-[#0d1321]/80 hover:bg-[#121a2d] border border-slate-800 hover:border-slate-700 text-slate-200 font-medium py-2.5 rounded-lg text-sm transition-colors flex items-center justify-center gap-2"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="currentColor"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="currentColor"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Google SSO Authorization</span>
            </button>
          </>
        )}

        <div className="mt-6 text-center text-xs text-slate-400 font-sans">
          {mode === 'login' && (
            <span>
              Don't have a profile?{' '}
              <button onClick={() => setMode('signup')} className="text-indigo-400 hover:text-indigo-300 font-medium font-mono">
                SIGNUP
              </button>
            </span>
          )}
          {mode === 'signup' && (
            <span>
              Already connected?{' '}
              <button onClick={() => setMode('login')} className="text-indigo-400 hover:text-indigo-300 font-medium font-mono">
                LOGIN
              </button>
            </span>
          )}
          {mode === 'forgot' && (
            <button onClick={() => setMode('login')} className="text-indigo-400 hover:text-indigo-300 font-medium font-mono">
              BACK_TO_LOGIN
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
