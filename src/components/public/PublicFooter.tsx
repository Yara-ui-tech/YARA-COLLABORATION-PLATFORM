import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin } from 'lucide-react';
import { ASSETS } from '../../constants/assets';
import { useAuth } from '../AuthContext';

export default function PublicFooter() {
  const { user, profile } = useAuth();
  const userEmail = (user?.email || profile?.email || '').toLowerCase().trim();
  const isAdmin =
    profile?.role === 'admin' ||
    userEmail === 'manongwasimbarashe394@gmail.com' ||
    userEmail === 'goyaracorp@gmail.com';
  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800/80 pt-14 pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-slate-800/80">
          {/* Organization Identity */}
          <div className="md:col-span-7 space-y-4">
            <Link to="/" className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shadow-md border border-slate-800 overflow-hidden">
                <img
                  src={ASSETS.LOGO}
                  alt="Young Africans Robotics Association"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div>
                <span className="text-lg font-black text-white tracking-tight">YARA</span>
                <p className="text-xs text-slate-400 font-semibold">Young Africans Robotics Association</p>
              </div>
            </Link>

            <p className="text-xs text-slate-400 leading-relaxed max-w-lg">
              Empowering African learners, educators, and schools through hands-on robotics education, embedded systems training, and national innovation championships.
            </p>

            <div className="pt-1 text-xs text-slate-400 space-y-1.5">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span>Mashonaland West Province &amp; Harare, Zimbabwe</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <a href="mailto:inforyaraorg@gmail.com" className="hover:text-white transition-colors">inforyaraorg@gmail.com</a>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>+263 78 895 3986 / 0717468236</span>
              </div>
            </div>
          </div>

          {/* Essential Navigation Links */}
          <div className="md:col-span-5">
            <h4 className="text-xs font-black uppercase tracking-wider text-white mb-4">
              Quick Links
            </h4>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <Link to="/learn" className="text-slate-400 hover:text-white transition-colors py-1">
                Robotics Academy
              </Link>
              <Link to="/events/ai-for-educators" className="text-slate-400 hover:text-white transition-colors py-1">
                AI for Educators Bootcamp
              </Link>
              <Link to="/shop" className="text-slate-400 hover:text-white transition-colors py-1">
                Hardware Shop
              </Link>
              <Link to="/competitions" className="text-slate-400 hover:text-white transition-colors py-1">
                Competitions
              </Link>
              <Link to="/chapters" className="text-slate-400 hover:text-white transition-colors py-1">
                School Chapters
              </Link>
              <Link to="/safeguarding" className="text-slate-400 hover:text-white transition-colors py-1">
                Safeguarding
              </Link>
              <Link to="/verify-certificate" className="text-slate-400 hover:text-white transition-colors py-1">
                Verify Certificate
              </Link>
              <Link to="/digital-hub" className="text-slate-400 hover:text-white transition-colors py-1">
                School Digital Hubs
              </Link>
              <Link to="/inclusion-fund" className="text-slate-400 hover:text-white transition-colors py-1">
                Digital Inclusion Fund
              </Link>
              <Link to="/regional-portal" className="text-slate-400 hover:text-white transition-colors py-1">
                Regional Coordination
              </Link>
              <Link to="/organisations" className="text-slate-400 hover:text-white transition-colors py-1">
                Organisation Portal
              </Link>
              <Link to="/talent-passport" className="text-slate-400 hover:text-white transition-colors py-1">
                Talent Passport &amp; AI
              </Link>
              <Link to="/ecosystem-demo" className="text-cyan-300 hover:text-white transition-colors py-1 font-semibold">
                Live Ecosystem Demo
              </Link>
              <Link to="/contact" className="text-slate-400 hover:text-white transition-colors py-1">
                Contact Support
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} Young Africans Robotics Association (YARA). All rights reserved.</span>
          <div className="flex items-center gap-3">
            <a href="https://www.yaria.tech" className="text-[#F5D77B] hover:underline font-bold">
              www.yaria.tech
            </a>
            {isAdmin && (
              <>
                <span>•</span>
                <Link to="/expo" className="text-cyan-300 hover:underline font-semibold">
                  Launch Expo Deck
                </Link>
              </>
            )}
            <span>•</span>
            <span className="text-slate-400 font-medium">Innovate. Educate. Empower.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
