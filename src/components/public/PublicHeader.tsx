import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  Menu, X, GraduationCap, ShieldCheck, ArrowRight, User, Award
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { ASSETS } from '../../constants/assets';
import { cn } from '../../lib/utils';

export default function PublicHeader() {
  const location = useLocation();
  const { user, profile } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const userEmail = (user?.email || profile?.email || '').toLowerCase().trim();
  const normalizedRole = String(profile?.role || user?.user_metadata?.role || '').toLowerCase().trim();
  const isAdmin =
    normalizedRole === 'admin' ||
    ['regional_coordinator', 'provincial_coordinator', 'district_coordinator', 'school_patron', 'coordinator'].includes(normalizedRole) ||
    userEmail === 'manongwasimbarashe394@gmail.com' ||
    userEmail === 'goyaracorp@gmail.com';
  const isMentor = normalizedRole === 'mentor';

  // Clean, focused primary navigation tabs — Econet E-Novate Expo falls under Events
  const navLinks = [
    { label: 'Home', path: '/' },
    { label: 'Events', path: '/events' },
    { label: 'Academy', path: '/learn' },
    { label: 'Shop', path: '/shop' },
    { label: 'Competitions', path: '/competitions' },
    { label: 'Partners', path: '/partners' },
  ];

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <header className="sticky top-0 z-50 bg-slate-950/95 backdrop-blur-md border-b border-slate-800/80 text-white transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-18 py-3">
          {/* Logo & Brand Identity */}
          <Link to="/" className="flex items-center gap-3 group shrink-0">
            <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shadow-md border border-slate-700/60 group-hover:scale-105 transition-all overflow-hidden">
              <img 
                src={ASSETS.LOGO} 
                alt="Young Africans Robotics Association (YARA)" 
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-black tracking-tight text-white group-hover:text-blue-400 transition-colors">
                  YARA
                </span>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#D9A52B]/20 text-[#F5D77B] border border-[#D9A52B]/40">
                  yaria.tech
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium tracking-wide hidden sm:block">
                Young Africans Robotics Association
              </p>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center space-x-1 font-semibold text-xs">
            {navLinks.map((item) => {
              const active = isActive(item.path);
              return (
                <Link
                  key={item.label}
                  to={item.path}
                  className={cn(
                    "px-3.5 py-2 rounded-xl transition-all cursor-pointer",
                    active
                      ? "text-blue-400 bg-blue-950/60 font-bold"
                      : "text-slate-300 hover:text-white hover:bg-slate-900"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions: Role-Specific Portal or Sign In / Join */}
          <div className="hidden lg:flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Admin Portal</span>
                  </Link>
                )}
                {isMentor && !isAdmin && (
                  <Link
                    to="/mentor-dashboard"
                    className="flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    <span>Mentor Portal</span>
                  </Link>
                )}
                {!isAdmin && !isMentor && (
                  <Link
                    to="/portal"
                    className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer"
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>My Portal</span>
                  </Link>
                )}
                <Link
                  to="/profile"
                  className="flex items-center justify-center p-2 rounded-xl bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-800 transition"
                  title="My Profile"
                >
                  <User className="w-4 h-4" />
                </Link>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/admissions"
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-blue-200 hover:text-white hover:bg-blue-900/60 transition-all cursor-pointer"
                >
                  Apply
                </Link>
                <Link
                  to="/auth"
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 transition-all cursor-pointer"
                >
                  Sign In
                </Link>

                <Link
                  to="/auth?mode=register"
                  className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white px-4 py-2 rounded-xl font-black text-xs uppercase tracking-wider shadow-md shadow-blue-900/30 transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span>Join YARA</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle Button */}
          <div className="flex items-center lg:!hidden">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 transition-colors"
              aria-label="Toggle navigation menu"
            >
              {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {isMobileMenuOpen && (
        <div className="lg:!hidden border-t border-slate-800 bg-slate-950 px-4 pt-3 pb-5 space-y-3 animate-in slide-in-from-top-4 duration-200">
          <div className="grid grid-cols-2 gap-2 pb-3 border-b border-slate-800">
            {user ? (
              <>
                {isAdmin ? (
                  <Link
                    to="/admin"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="col-span-2 flex items-center justify-center gap-2 bg-red-600 text-white py-2.5 rounded-xl font-bold text-xs shadow-md"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Open Admin Portal</span>
                  </Link>
                ) : isMentor ? (
                  <Link
                    to="/mentor-dashboard"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="col-span-2 flex items-center justify-center gap-2 bg-amber-600 text-white py-2.5 rounded-xl font-bold text-xs shadow-md"
                  >
                    <Award className="w-4 h-4" />
                    <span>Open Mentor Portal</span>
                  </Link>
                ) : (
                  <Link
                    to="/learn"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="col-span-2 flex items-center justify-center gap-2 bg-emerald-600 text-white py-2.5 rounded-xl font-bold text-xs shadow-md"
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>Enter Academy</span>
                  </Link>
                )}
              </>
            ) : (
              <>
                <Link
                  to="/auth"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 bg-slate-900 text-slate-200 py-2.5 rounded-xl font-bold text-xs border border-slate-800 cursor-pointer"
                >
                  <span>Sign In</span>
                </Link>
                <Link
                  to="/auth?mode=register"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 bg-blue-600 text-white py-2.5 rounded-xl font-black text-xs uppercase tracking-wider cursor-pointer"
                >
                  <span>Join YARA</span>
                </Link>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1">
            {navLinks.map((item) => (
              <Link
                key={item.label}
                to={item.path}
                onClick={() => setIsMobileMenuOpen(false)}
                className={cn(
                  "px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer",
                  isActive(item.path)
                    ? "bg-blue-950 text-blue-400 font-bold"
                    : "text-slate-300 hover:bg-slate-900"
                )}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
