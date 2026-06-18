import React, { useState, useEffect } from 'react';
import { api } from '../utils/api.ts';
import { Settings, Bell, Mail, Shield, CheckCircle, RefreshCw } from 'lucide-react';

interface Preference {
  minutes_before: number;
  channel_browser: number;
  channel_email: number;
  channel_in_app: number;
}

export default function SettingsPage() {
  const [preferences, setPreferences] = useState<Preference[]>([
    { minutes_before: 1440, channel_browser: 1, channel_email: 0, channel_in_app: 1 },
    { minutes_before: 60, channel_browser: 1, channel_email: 0, channel_in_app: 1 },
    { minutes_before: 15, channel_browser: 1, channel_email: 0, channel_in_app: 1 },
    { minutes_before: 5, channel_browser: 1, channel_email: 0, channel_in_app: 1 },
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [pushEnabled, setPushEnabled] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      setLoading(true);
      try {
        const prefs = await api.get('/reminders/preferences');
        if (prefs && prefs.length > 0) {
          setPreferences(prefs);
        }
        
        // Check if push is already registered in browser
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            const sub = await reg.pushManager.getSubscription();
            if (sub) {
              setPushEnabled(true);
            }
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadSettings();
  }, []);

  const handleCheckboxChange = (minutes: number, channel: 'channel_browser' | 'channel_email' | 'channel_in_app', checked: boolean) => {
    setPreferences(prev =>
      prev.map(p =>
        p.minutes_before === minutes
          ? { ...p, [channel]: checked ? 1 : 0 }
          : p
      )
    );
  };

  const handleSavePreferences = async () => {
    setSaving(true);
    setMsg('');
    try {
      await api.post('/reminders/preferences', { preferences });
      setMsg('Preferences updated successfully.');
    } catch (err: any) {
      setMsg(`Failed: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePush = async () => {
    setMsg('');
    if (pushEnabled) {
      // Unsubscribe
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            const sub = await reg.pushManager.getSubscription();
            if (sub) {
              await sub.unsubscribe();
              setPushEnabled(false);
              setMsg('Successfully unsubscribed from browser push alerts.');
            }
          }
        }
      } catch (err) {
        setMsg('Unsubscribe failed.');
      }
    } else {
      // Subscribe
      try {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
          throw new Error('Push notifications are not supported in this browser.');
        }

        // Register dummy service worker if not already registered
        let reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
          // Register inline service worker
          const swCode = `
            self.addEventListener('push', function(e) {
              const data = e.data ? e.data.json() : {};
              self.registration.showNotification(data.title || 'Contest Alert!', {
                body: data.body || 'Upcoming contest starting soon.',
                icon: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="%236366f1" stroke-width="2"%3E%3Cpath d="m8 3 4 8 5-5 5 15H2L8 3z"/%3E%3C/svg%3E'
              });
            });
          `;
          const blob = new Blob([swCode], { type: 'application/javascript' });
          const url = URL.createObjectURL(blob);
          reg = await navigator.serviceWorker.register(url);
          console.log('Registered temporary Service Worker for local Push demo.');
        }

        // Fetch VAPID key
        const keyRes = await api.get('/reminders/vapid-key');
        const applicationServerKey = urlBase64ToUint8Array(keyRes.publicKey);

        const subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey
        });

        // Send to backend
        await api.post('/reminders/subscribe', { subscription });
        setPushEnabled(true);
        setMsg('Successfully registered this browser for contest push notifications!');
      } catch (err: any) {
        setMsg(`Subscription failed: ${err.message}`);
      }
    }
  };

  // Helper utility to convert base64 VAPID key
  function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  const getIntervalLabel = (mins: number) => {
    if (mins === 1440) return '24 Hours Before';
    if (mins === 60) return '1 Hour Before';
    return `${mins} Minutes Before`;
  };

  return (
    <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#090d16]">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <Settings className="w-6 h-6 text-indigo-400" /> Account Settings
        </h1>
        <p className="text-slate-400 text-xs mt-1">
          Configure notification dispatch settings, register push browsers, and manage security credentials.
        </p>
      </div>

      {msg && (
        <div className={`mb-6 p-3 rounded-lg border text-sm flex items-center gap-2.5 ${
          msg.includes('Success') || msg.includes('updated')
            ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200' 
            : 'bg-red-950/40 border-red-500/30 text-red-200'
        }`}>
          <CheckCircle className={`w-4 h-4 ${msg.includes('Success') || msg.includes('updated') ? 'text-emerald-400' : 'text-red-400'}`} />
          <span>{msg}</span>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-500 font-mono">LOADING_SETTINGS_PANEL...</p>
        </div>
      ) : (
        <div className="space-y-6 max-w-3xl">
          {/* Notification Grid */}
          <div className="bg-[#0f172a]/40 border border-slate-800/80 rounded-xl p-5">
            <h3 className="font-bold text-slate-200 text-sm tracking-wide flex items-center gap-2 mb-4">
              <Bell className="w-4.5 h-4.5 text-indigo-400" /> Contest Reminder Timers
            </h3>
            
            <div className="divide-y divide-slate-800/60 text-xs">
              {preferences.map((p) => (
                <div key={p.minutes_before} className="py-3 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                  <span className="font-semibold text-slate-300">{getIntervalLabel(p.minutes_before)}</span>
                  
                  <div className="flex items-center gap-6">
                    <label className="flex items-center gap-2 text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={p.channel_browser === 1}
                        onChange={(e) => handleCheckboxChange(p.minutes_before, 'channel_browser', e.target.checked)}
                        className="accent-indigo-600 rounded"
                      />
                      Browser Push
                    </label>
                    <label className="flex items-center gap-2 text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={p.channel_email === 1}
                        onChange={(e) => handleCheckboxChange(p.minutes_before, 'channel_email', e.target.checked)}
                        className="accent-indigo-600 rounded"
                      />
                      Email Notification
                    </label>
                    <label className="flex items-center gap-2 text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={p.channel_in_app === 1}
                        onChange={(e) => handleCheckboxChange(p.minutes_before, 'channel_in_app', e.target.checked)}
                        className="accent-indigo-600 rounded"
                      />
                      In-App Panel
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-4 mt-2 border-t border-slate-800/40">
              <button
                onClick={handleSavePreferences}
                disabled={saving}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs text-white font-semibold px-4 py-2 rounded-lg transition-colors shadow-md hover:shadow-indigo-500/10"
              >
                {saving ? 'Updating...' : 'Save Settings'}
              </button>
            </div>
          </div>

          {/* Push Registration settings */}
          <div className="bg-[#0f172a]/40 border border-slate-800/80 rounded-xl p-5">
            <h3 className="font-bold text-slate-200 text-sm tracking-wide flex items-center gap-2 mb-3">
              <Shield className="w-4.5 h-4.5 text-indigo-400" /> Push Alert Delivery
            </h3>
            <p className="text-slate-400 text-xs mb-5">
              Link this browser to receive push notifications even when the application is closed.
            </p>
            <button
              onClick={handleTogglePush}
              className={`text-xs font-semibold px-4 py-2.5 rounded-lg border transition-colors ${
                pushEnabled 
                  ? 'bg-red-950/20 border-red-500/30 text-red-400 hover:bg-red-900/10' 
                  : 'bg-indigo-600 border-transparent hover:bg-indigo-500 text-white shadow-lg hover:shadow-indigo-500/10'
              }`}
            >
              {pushEnabled ? 'Disable Push Alerts' : 'Enable Browser Push Alerts'}
            </button>
          </div>

          {/* Email Settings mock card */}
          <div className="bg-[#0f172a]/40 border border-slate-800/80 rounded-xl p-5">
            <h3 className="font-bold text-slate-200 text-sm tracking-wide flex items-center gap-2 mb-3">
              <Mail className="w-4.5 h-4.5 text-indigo-400" /> Email Dispatch Settings
            </h3>
            <p className="text-slate-400 text-xs mb-4">
              Connect custom SMTP settings to deliver email notifications. Email triggers default to a logged ethereal account mock when empty.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs mb-2">
              <div>
                <label className="block text-slate-500 mb-1">SMTP HOST</label>
                <input
                  type="text"
                  disabled
                  value="smtp.ethereal.email"
                  className="w-full bg-slate-900 border border-slate-800/80 rounded-lg py-2 px-3 text-slate-400 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">SMTP PORT</label>
                <input
                  type="text"
                  disabled
                  value="587"
                  className="w-full bg-slate-900 border border-slate-800/80 rounded-lg py-2 px-3 text-slate-400 cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
export { SettingsPage };
