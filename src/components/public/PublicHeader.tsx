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

  const navLinks = [
    { label: 'Home', path: '/' },
    { label: 'About', path: '/about' },
    { label: 'Programmes', path: '/programs' },
    { label: 'Chapters', path: '/chapters' },
    { label: 'Events', path: '/events' },
    { label: 'Impact', path: '/impact' },
    { label: 'Contact', path: '/contact' },
  ];

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <header className="sticky top-0 z-50 bg-[#101E48] border-b border-white/10 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Official YARA Logo & Identity */}
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-white p-1 flex items-center justify-center overflow-hidden">
              <img
                src={ASSETS.LOGO}
                alt="Young Africans Robotics Association (YARA)"
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="leading-tight">
              <span className="text-base font-bold tracking-tight text-white block">
                YARA
              </span>
              <span className="text-[10px] text-blue-200/85 font-medium hidden sm:block">
                Young Africans Robotics Association
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1 text-xs font-medium">
            {navLinks.map((item) => {
              const active = isActive(item.path);
              return (
                <Link
                  key={item.label}
                  to={item.path}
                  className={cn(
                    'px-3 py-2 rounded-lg transition-colors cursor-pointer',
                    active
                      ? 'bg-[#174A9C] text-white font-semibold'
                      : 'text-blue-100/85 hover:text-white hover:bg-white/10'
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="hidden lg:flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="flex items-center gap-1.5 bg-[#174A9C] hover:bg-[#3475C8] text-white px-3.5 py-2 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Admin</span>
                  </Link>
                )}
                {isMentor && !isAdmin && (
                  <Link
                    to="/mentor-dashboard"
                    className="flex items-center gap-1.5 bg-[#174A9C] hover:bg-[#3475C8] text-white px-3.5 py-2 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    <span>Mentor Portal</span>
                  </Link>
                )}
                {!isAdmin && !isMentor && (
                  <Link
                    to="/portal"
                    className="flex items-center gap-1.5 bg-[#3475C8] hover:bg-[#174A9C] text-white px-3.5 py-2 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>My Portal</span>
                  </Link>
                )}
                <Link
                  to="/profile"
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                  title="My Profile"
                >
                  <User className="w-4 h-4" />
                </Link>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/auth"
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-blue-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="bg-[#3475C8] hover:bg-[#174A9C] text-white px-4 py-2 rounded-lg font-semibold text-xs transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span>Join YARA</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <div className="flex items-center lg:!hidden">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Toggle navigation menu"
            >
              {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="lg:!hidden border-t border-white/10 bg-[#101E48] px-4 pt-3 pb-5 space-y-3">
          <div className="grid grid-cols-2 gap-2 pb-3 border-b border-white/10">
            {user ? (
              <>
                {isAdmin ? (
                  <Link
                    to="/admin"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="col-span-2 flex items-center justify-center gap-2 bg-[#174A9C] text-white py-2.5 rounded-lg font-semibold text-xs"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Open Admin Console</span>
                  </Link>
                ) : isMentor ? (
                  <Link
                    to="/mentor-dashboard"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="col-span-2 flex items-center justify-center gap-2 bg-[#174A9C] text-white py-2.5 rounded-lg font-semibold text-xs"
                  >
                    <Award className="w-4 h-4" />
                    <span>Open Mentor Portal</span>
                  </Link>
                ) : (
                  <Link
                    to="/portal"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="col-span-2 flex items-center justify-center gap-2 bg-[#3475C8] text-white py-2.5 rounded-lg font-semibold text-xs"
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>Open Student Portal</span>
                  </Link>
                )}
              </>
            ) : (
              <>
                <Link
                  to="/auth"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 bg-white/10 text-white py-2.5 rounded-lg font-semibold text-xs"
                >
                  <span>Sign In</span>
                </Link>
                <Link
                  to="/auth?mode=register"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 bg-[#3475C8] text-white py-2.5 rounded-lg font-semibold text-xs"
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
                  'px-3 py-2.5 rounded-lg text-xs font-medium transition-colors',
                  isActive(item.path)
                    ? 'bg-[#174A9C] text-white font-semibold'
                    : 'text-blue-100/85 hover:bg-white/10'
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
