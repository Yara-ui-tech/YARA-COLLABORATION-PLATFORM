import React from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { 
  Home, User, Users, 
  LogOut, Menu, X, 
  ShieldCheck, Brain, Trophy, Award, Sparkles, Monitor, HeartHandshake
} from 'lucide-react';
import { safeSignOut } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { ASSETS } from '../constants/assets';
import { OfflineBanner } from './OfflineBanner';
import MobileBottomNav from './public/MobileBottomNav';
import { NotificationBell } from './notifications/NotificationCenter';

interface NavItem {
  path: string;
  icon: any;
  label: string;
  badge?: string;
  adminOnly?: boolean;
  mentorOnly?: boolean;
}

// Simple, plain-English portal links so first-time & rural learners are never overwhelmed
const navItems: NavItem[] = [
  { path: '/', icon: Home, label: 'Home' },
  { path: '/learn', icon: Brain, label: 'Lessons & Courses' },
  { path: '/talent-passport', icon: Sparkles, label: 'Career Helper' },
  { path: '/digital-hub', icon: Monitor, label: 'School Lab Login' },
  { path: '/profile', icon: User, label: 'My Profile & ID' },
  { path: '/mentor-dashboard', icon: Award, label: 'Mentor Portal', badge: 'Mentor', mentorOnly: true },
  { path: '/admin', icon: ShieldCheck, label: 'Command Console', badge: 'Admin', adminOnly: true },
];

export default function Layout() {
  const location = useLocation();
  const { user, profile, signOut } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);

  const handleLogout = async () => {
    if (signOut) {
      await signOut();
    } else {
      await safeSignOut();
      window.location.href = '/auth';
    }
  };

  const userEmail = (user?.email || profile?.email || '').toLowerCase().trim();
  const normalizedRole = String(profile?.role || user?.user_metadata?.role || '').toLowerCase().trim();
  const isMasterAdmin =
    normalizedRole === 'admin' ||
    userEmail === 'manongwasimbarashe394@gmail.com' ||
    userEmail === 'goyaracorp@gmail.com';
  const isRegionalCoordinator = [
    'regional_coordinator',
    'provincial_coordinator',
    'district_coordinator',
    'school_patron',
    'coordinator'
  ].includes(normalizedRole);
  const isAdmin = isMasterAdmin || isRegionalCoordinator;
  const isMentor = normalizedRole === 'mentor' || isAdmin;

  const visibleNavItems = navItems.filter(
    item => (!item.adminOnly || isAdmin) && (!item.mentorOnly || isMentor)
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-white border-r border-slate-200 sticky top-0 h-screen shrink-0">
        {/* Brand Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <Link to="/" className="flex items-center space-x-3 group">
            <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 shadow-xs flex items-center justify-center text-white overflow-hidden p-0.5 group-hover:scale-105 transition-all">
              {ASSETS.LOGO ? (
                <img src={ASSETS.LOGO} alt="YARA" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
              ) : (
                <span className="text-lg font-black tracking-tighter text-amber-400">Y</span>
              )}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-black text-slate-900 tracking-tight leading-none">YARA</h1>
                <span className="text-[8px] font-bold px-1.5 py-0.2 rounded uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200">
                  Africa
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5 truncate max-w-[130px]">
                Robotics &amp; AI Academy
              </p>
            </div>
          </Link>

          <NotificationBell />
        </div>

        {/* Clean Structured Navigation Items */}
        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const isActive =
              location.pathname === item.path ||
              (item.path === '/learn' && location.pathname.startsWith('/learning')) ||
              (item.path !== '/' && location.pathname.startsWith(item.path));

            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "flex items-center justify-between px-3 py-2.5 rounded-xl transition-colors duration-150 text-xs font-semibold",
                  isActive
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                )}
              >
                <div className="flex items-center space-x-2.5 min-w-0">
                  <item.icon className={cn(
                    "w-4 h-4 shrink-0",
                    isActive ? "text-amber-400" : "text-slate-400"
                  )} />
                  <span className="truncate">{item.label}</span>
                </div>

                {item.badge && (
                  <span className={cn(
                    "px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0",
                    isActive
                      ? "bg-amber-400/20 text-amber-300"
                      : "bg-amber-50 text-amber-800 border border-amber-200/60"
                  )}>
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-100 bg-white space-y-2">
          <div className="px-2.5 py-2 rounded-xl bg-blue-50/70 border border-blue-100 text-[11px] text-blue-900 leading-snug">
            <span className="font-bold block">Need Help?</span>
            Ask your School Patron, teacher, or visit{' '}
            <Link to="/feedback" className="underline font-semibold">
              Help Desk
            </Link>.
          </div>
          <div className="flex items-center space-x-2.5 px-2 py-1">
            <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 font-bold text-xs overflow-hidden border border-slate-200 shrink-0">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.display_name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                profile?.display_name?.[0] || 'U'
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{profile?.display_name || 'Innovator'}</p>
              <p className="text-[10px] text-slate-400 truncate capitalize">{(profile as any)?.chapter_position || profile?.role || 'Member'}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center space-x-2 px-3 py-1.5 w-full rounded-lg text-xs text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors duration-150 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between sticky top-0 z-40">
        <Link to="/" className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-slate-950 rounded-lg flex items-center justify-center text-white overflow-hidden p-0.5 border border-slate-800">
            {ASSETS.LOGO ? (
              <img src={ASSETS.LOGO} alt="YARA" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
            ) : (
              <span className="text-sm font-black">Y</span>
            )}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-bold text-slate-900 leading-none">YARA</h1>
              <span className="text-[8px] font-bold px-1 py-0.5 rounded uppercase bg-blue-100 text-blue-800">
                AFRICA
              </span>
            </div>
            <p className="text-[9px] text-slate-500 font-semibold">Robotics Academy</p>
          </div>
        </Link>

        <div className="flex items-center space-x-1.5">
          <NotificationBell />
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Toggle Navigation Menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="md:hidden fixed inset-0 z-40 bg-white pt-16 overflow-y-auto"
          >
            <nav className="p-4 space-y-1">
              {visibleNavItems.map((item) => {
                const isActive =
                  location.pathname === item.path ||
                  (item.path === '/learn' && location.pathname.startsWith('/learning')) ||
                  (item.path !== '/' && location.pathname.startsWith(item.path));
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-200 text-xs font-semibold",
                      isActive
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-100"
                    )}
                  >
                    <div className="flex items-center space-x-2.5">
                      <item.icon className={cn("w-4 h-4", isActive ? "text-amber-400" : "text-slate-400")} />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-800">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleLogout();
                }}
                className="flex items-center space-x-3 px-4 py-3 w-full rounded-2xl text-red-600 hover:bg-red-50 transition-colors duration-200 mt-4 text-xs font-bold"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto relative pb-16 md:pb-0">
        <OfflineBanner />
        <main id="main-content" className="flex-1 p-4 md:p-8">
          <div className="max-w-6xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
      <MobileBottomNav />
    </div>
  );
}
