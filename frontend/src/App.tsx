import React, { useState, useEffect } from 'react';
import { api, getToken, removeToken, getUser } from './utils/api.ts';
import Auth from './pages/Auth.tsx';
import Onboarding from './pages/Onboarding.tsx';
import Navigation from './components/Navigation.tsx';
import DashboardOverview from './pages/DashboardOverview.tsx';
import WeeklyPlanner from './pages/WeeklyPlanner.tsx';
import UpcomingContests from './pages/UpcomingContests.tsx';
import MyProfiles from './pages/MyProfiles.tsx';
import ContestHistory from './pages/ContestHistory.tsx';
import AnalyticsDashboard from './pages/AnalyticsDashboard.tsx';
import SettingsPage from './pages/Settings.tsx';

import { RefreshCw } from 'lucide-react';

export default function App() {
  const [token, setTokenState] = useState<string | null>(getToken());
  const [user, setUserState] = useState<any | null>(getUser());
  const [isOnboarded, setIsOnboarded] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);

  // Sync token and user states
  const handleLoginSuccess = (userData: any) => {
    setTokenState(getToken());
    setUserState(userData);
    checkOnboardingStatus();
  };

  const handleLogout = () => {
    removeToken();
    setTokenState(null);
    setUserState(null);
    setIsOnboarded(null);
    setActiveTab('dashboard');
  };

  const checkOnboardingStatus = async () => {
    if (!getToken()) return;
    try {
      const platforms: any[] = await api.get('/profiles/platforms');
      setIsOnboarded(platforms.length > 0);
    } catch (err) {
      console.error('Failed to verify connected platforms:', err);
      setIsOnboarded(false);
    }
  };

  useEffect(() => {
    if (token) {
      setLoading(true);
      // Run onboarding evaluation and fetch user
      api.get('/auth/me')
        .then((profile) => {
          setUserState(profile);
          return checkOnboardingStatus();
        })
        .catch(() => {
          handleLogout();
        })
        .finally(() => {
          setLoading(false);
        });
    } else {
      setIsOnboarded(null);
    }
  }, [token]);

  const renderActiveContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardOverview setActiveTab={setActiveTab} />;
      case 'planner':
        return <WeeklyPlanner />;
      case 'upcoming':
        return <UpcomingContests initialSearch={searchQuery} />;
      case 'profiles':
        return <MyProfiles />;
      case 'history':
        return <ContestHistory />;
      case 'analytics':
        return <AnalyticsDashboard />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardOverview setActiveTab={setActiveTab} />;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d16] flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin" />
        <span className="text-xs text-slate-500 font-mono">RESOLVING_SECURITY_SESSION...</span>
      </div>
    );
  }

  // 1. Unauthenticated View
  if (!token) {
    return <Auth onLoginSuccess={handleLoginSuccess} />;
  }

  // 2. Authenticated but Needs Onboarding View
  if (isOnboarded === false) {
    return <Onboarding onOnboardingComplete={() => setIsOnboarded(true)} />;
  }

  // 3. Fully Logged In & Onboarded Layout
  return (
    <Navigation 
      activeTab={activeTab} 
      setActiveTab={setActiveTab} 
      user={user} 
      onLogout={handleLogout}
      onSearchChange={(q) => {
        setSearchQuery(q);
        setActiveTab('upcoming'); // Switch directly to catalog
      }}
    >
      {renderActiveContent()}
    </Navigation>
  );
}
export { App };
