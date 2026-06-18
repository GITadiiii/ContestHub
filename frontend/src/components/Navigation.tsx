import React, { useState, useEffect } from 'react';
import { api, removeToken } from '../utils/api.ts';
import { 
  Code, LayoutDashboard, Calendar, ListTodo, UserCheck, 
  History, BarChart3, Settings, Bell, Search, LogOut, ChevronLeft, Menu
} from 'lucide-react';

interface NavigationProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  user: any;
  onLogout: () => void;
  onSearchChange: (query: string) => void;
  children?: React.ReactNode;
}

export default function Navigation({ 
  activeTab, 
  setActiveTab, 
  user, 
  onLogout,
  onSearchChange,
  children
}: NavigationProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch notifications
  const loadNotifications = async () => {
    try {
      const data = await api.get('/notifications');
      setNotifications(data);
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  };

  useEffect(() => {
    loadNotifications();
    // Poll notifications every 30 seconds
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchChange(searchQuery);
    setActiveTab('upcoming'); // Redirect to search results page
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post('/notifications/read');
      loadNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'planner', label: 'Weekly Planner', icon: Calendar },
    { id: 'upcoming', label: 'Upcoming Contests', icon: ListTodo },
    { id: 'profiles', label: 'My Profiles', icon: UserCheck },
    { id: 'history', label: 'Contest History', icon: History },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <div className="flex h-screen overflow-hidden bg-[#090d16]">
      {/* Sidebar */}
      <aside className={`bg-[#0f172a]/95 border-r border-slate-800/80 transition-all duration-300 flex flex-col z-20 ${
        sidebarOpen ? 'w-64' : 'w-16'
      }`}>
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
              <Code className="w-4.5 h-4.5" />
            </div>
            {sidebarOpen && (
              <span className="font-sans font-bold text-sm tracking-tight text-white whitespace-nowrap">
                Contest<span className="text-indigo-400">Hub</span>
              </span>
            )}
          </div>
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="text-slate-500 hover:text-slate-300 p-1.5 rounded-lg hover:bg-slate-800/50 hidden md:block"
          >
            <ChevronLeft className={`w-4 h-4 transition-transform ${!sidebarOpen && 'rotate-180'}`} />
          </button>
        </div>

        {/* Menu Items */}
        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all group ${
                  isActive 
                    ? 'bg-indigo-600/15 border border-indigo-500/25 text-indigo-300' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#1e293b]/40 border border-transparent'
                }`}
              >
                <Icon className={`w-4.5 h-4.5 shrink-0 ${
                  isActive ? 'text-indigo-400' : 'text-slate-400 group-hover:text-slate-300'
                }`} />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* User Footer Profile */}
        <div className="p-3 border-t border-slate-800/80 bg-[#0c1322]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <img 
                src={user?.avatar_url || 'https://api.dicebear.com/7.x/bottts/svg?seed=user'} 
                alt="Avatar" 
                className="w-8 h-8 rounded-full border border-slate-700 shrink-0 bg-[#0f172a]"
              />
              {sidebarOpen && (
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-200 truncate leading-tight">{user?.name || 'Tourist'}</p>
                  <p className="text-[10px] text-slate-500 truncate leading-none mt-0.5">{user?.email || 'developer@domain.com'}</p>
                </div>
              )}
            </div>
            {sidebarOpen && (
              <button 
                onClick={onLogout}
                className="text-slate-500 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
                title="Logout Session"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Navbar */}
        <header className="h-16 bg-[#0f172a]/95 border-b border-slate-800/80 flex items-center justify-between px-6 z-10">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-slate-400 hover:text-slate-200 md:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>
            
            {/* Search Box */}
            <form onSubmit={handleSearchSubmit} className="relative w-64 md:w-80">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                placeholder="Search upcoming contests..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#090d16] border border-slate-800 rounded-lg py-1.5 pl-9 pr-4 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500/60 transition-colors"
              />
            </form>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-4">
            {/* Notification Bell Panel */}
            <div className="relative">
              <button 
                onClick={() => setShowNotifications(!showNotifications)}
                className="text-slate-400 hover:text-slate-200 p-2 rounded-lg hover:bg-slate-800/50 relative"
              >
                <Bell className="w-4.5 h-4.5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-indigo-500 rounded-full glow-indigo animate-pulse"></span>
                )}
              </button>

              {/* Notification Overlay Menu */}
              {showNotifications && (
                <div className="absolute right-0 mt-2.5 w-80 max-h-[400px] overflow-y-auto bg-slate-900 border border-slate-800 rounded-xl shadow-2xl z-30 py-2">
                  <div className="px-4 py-2 border-b border-slate-800 flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-300 font-mono">NOTIFICATIONS</span>
                    {unreadCount > 0 && (
                      <button 
                        onClick={handleMarkAllRead}
                        className="text-[10px] text-indigo-400 hover:text-indigo-300 underline font-mono"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>
                  
                  <div className="divide-y divide-slate-800/80">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-slate-500 text-xs font-mono">
                        NO_NOTIFICATIONS_FOUND
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className={`p-3 text-xs leading-normal ${!n.read ? 'bg-indigo-600/5' : ''}`}>
                          <div className="flex justify-between items-start mb-0.5">
                            <h4 className="font-semibold text-slate-200">{n.title}</h4>
                            <span className="text-[9px] text-slate-500 font-mono">
                              {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-slate-400">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Avatar Box */}
            <div className="flex items-center gap-2">
              <img 
                src={user?.avatar_url || 'https://api.dicebear.com/7.x/bottts/svg?seed=user'} 
                alt="Avatar" 
                className="w-8 h-8 rounded-full border border-indigo-500/20 bg-slate-800"
              />
              <span className="text-xs font-semibold text-slate-300 hidden sm:block">
                {user?.name}
              </span>
            </div>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}
export { Navigation };
