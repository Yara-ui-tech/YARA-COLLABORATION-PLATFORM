import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Building2, School, Users, Cpu, MapPin, Search, Filter, 
  FileText, ExternalLink, ChevronRight, CheckCircle2, 
  Plus, Shield, Globe, Award, BookOpen, Layers, ArrowUpRight,
  Landmark, UserCheck, UserPlus, LayoutGrid, List
} from 'lucide-react';
import { Chapter, ChapterCategory, ChapterRegistrationRequest } from '../types/chapters';
import { getChapters, detectUserChapter, PROVINCIAL_LEAD_UNIVERSITIES } from '../services/chaptersService';
import { useAuth } from '../components/AuthContext';
import ChapterDetailModal from '../components/chapters/ChapterDetailModal';
import SecretaryReportModal from '../components/chapters/SecretaryReportModal';
import ChapterRegistrationModal from '../components/chapters/ChapterRegistrationModal';
import ChapterAutoSuggestCard from '../components/chapters/ChapterAutoSuggestCard';
import JoinChapterModal from '../components/chapters/JoinChapterModal';
import ZimbabweChapterHierarchy from '../components/chapters/ZimbabweChapterHierarchy';
import { ZIMBABWE_GOVERNMENT_MINISTRIES, getProvincialMinistries } from '../constants/zimbabweHierarchy';
import Breadcrumbs from '../components/Breadcrumbs';
import { cn } from '../lib/utils';

export default function Chapters() {
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedProvince, setSelectedProvince] = useState<string>('ALL');

  // Modals
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportChapter, setReportChapter] = useState<Chapter | null>(null);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinPreselectedId, setJoinPreselectedId] = useState<string | undefined>(undefined);

  // View mode: hierarchy, grid or provincial
  const [viewMode, setViewMode] = useState<'hierarchy' | 'grid' | 'provincial'>('hierarchy');

  // Auto-detected User Chapter
  const [userChapterMatch, setUserChapterMatch] = useState<any>(null);

  const fetchChapterData = async () => {
    setLoading(true);
    const data = await getChapters(isAdmin);
    setChapters(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchChapterData();
  }, [isAdmin]);

  useEffect(() => {
    async function checkAffiliation() {
      if (profile && chapters.length > 0) {
        const match = await detectUserChapter({
          name: profile.display_name,
          email: profile.email,
          phone: profile.phone_number
        });
        setUserChapterMatch(match);
      }
    }
    checkAffiliation();
  }, [profile, chapters]);

  // Categories list
  const categoryFilters = [
    { id: 'ALL', label: 'All Chapters', icon: Layers },
    { id: 'university', label: 'University Chapters (CUT, UZ...)', icon: Building2 },
    { id: 'high_school', label: 'High School Chapters', icon: School },
    { id: 'primary_school', label: 'Primary School Chapters', icon: BookOpen },
    { id: 'community_youth', label: 'Community Youths Chapters', icon: Users },
    { id: 'polytechnic', label: 'Polytechnics & Colleges', icon: Cpu }
  ];

  // Provinces
  const provinces = [
    'ALL', 'Harare', 'Bulawayo', 'Mashonaland West', 'Mashonaland Central', 
    'Mashonaland East', 'Manicaland', 'Midlands', 'Masvingo', 
    'Matabeleland North', 'Matabeleland South'
  ];

  // Filtered Chapters
  const filteredChapters = useMemo(() => {
    return chapters.filter(c => {
      const matchSearch = 
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.institution_or_community.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.province.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.district_or_city.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.focus_areas?.some(f => f.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchCat = selectedCategory === 'ALL' || c.category === selectedCategory;
      const matchProv = selectedProvince === 'ALL' || c.province === selectedProvince;

      return matchSearch && matchCat && matchProv;
    });
  }, [chapters, searchQuery, selectedCategory, selectedProvince]);

  // Aggregated Stats
  const stats = useMemo(() => {
    const totalChapters = chapters.length;
    const totalMembers = chapters.reduce((acc, c) => acc + (c.total_members_count || (c.members?.length || 0)), 0);
    const totalProjects = chapters.reduce((acc, c) => acc + (c.projects?.length || c.active_projects_count || 0), 0);
    const uniqueProvinces = new Set(chapters.map(c => c.province)).size;

    return { totalChapters, totalMembers, totalProjects, uniqueProvinces };
  }, [chapters]);

  const handleOpenReportModal = (chap?: Chapter) => {
    setReportChapter(chap || (chapters.length > 0 ? chapters[0] : null));
    setReportModalOpen(true);
  };

  const handleEnterChapterPortal = (chap: Chapter) => {
    setSelectedChapter(chap);
  };

  return (
    <div className="min-h-screen bg-slate-50/50 py-8 md:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 md:space-y-8">
        
        {/* Breadcrumb Navigation Trail */}
        <Breadcrumbs
          items={[
            { label: 'Chapters', href: '/chapters' },
            { label: '🇿🇼 Zimbabwe' },
            ...(selectedProvince !== 'ALL' ? [{ label: selectedProvince }] : [])
          ]}
        />

        {/* Top Hero Banner */}
        <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 text-white p-8 md:p-12 shadow-2xl border border-slate-800">
          <div className="relative z-10 max-w-3xl space-y-4">
            <div className="inline-flex items-center space-x-2 px-3 py-1 bg-amber-400/20 text-amber-300 border border-amber-400/30 rounded-full text-xs font-black uppercase tracking-wider">
              <Globe className="w-3.5 h-3.5" />
              <span>YARA National Robotics Chapters Network</span>
            </div>

            <h1 className="text-3xl md:text-5xl font-black tracking-tight leading-tight">
              YARA Chapters & Provincial Hubs
            </h1>

            <p className="text-slate-300 text-sm md:text-base leading-relaxed">
              Explore hands-on robotics chapters across all Zimbabwean universities (UZ, NUST, CUT, MSU, HIT, GZU, BUSE, MSUAS, MUAST, LSU, GSU, Africa University, Solusi, CUZ, WUA, ZEGU, RCU, AJU, ZOU, ZNDU, Harare & Bulawayo Polytechnics), high schools, and community centers. Members can join their university section, form specialized clubs with their university peers, or register their own school, college, or community hub.
            </p>

            {/* Quick Action Buttons */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                onClick={() => setRegisterModalOpen(true)}
                className="px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-lg shadow-amber-400/20 flex items-center space-x-2 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Register a New Chapter</span>
              </button>

              <button
                onClick={() => { setJoinPreselectedId(undefined); setJoinModalOpen(true); }}
                className="px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-xs shadow-lg shadow-emerald-500/20 flex items-center space-x-2 transition-all"
              >
                <UserPlus className="w-4 h-4" />
                <span>Join a Chapter / University</span>
              </button>

              <button
                onClick={() => { setJoinPreselectedId(undefined); setJoinModalOpen(true); }}
                className="px-6 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-bold text-xs flex items-center space-x-2 transition-all"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                <span>+ Add Your School or Community Section</span>
              </button>

              <button
                onClick={() => handleOpenReportModal()}
                className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 flex items-center space-x-2 transition-all"
              >
                <FileText className="w-4 h-4" />
                <span>Submit Secretary Report</span>
              </button>

              {isAdmin && (
                <a
                  href="/admin?tab=chapters"
                  className="px-6 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-bold text-xs flex items-center space-x-2 transition-all"
                >
                  <Shield className="w-4 h-4 text-amber-400" />
                  <span>Admin: Assess Chapter Registrations</span>
                </a>
              )}
            </div>
          </div>

          {/* Stats Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-8 border-t border-white/10 relative z-10">
            <div>
              <span className="text-2xl sm:text-3xl font-black text-white">{stats.totalChapters}</span>
              <span className="text-xs font-bold text-slate-400 block">Active Chapters</span>
            </div>
            <div>
              <span className="text-2xl sm:text-3xl font-black text-amber-400">{stats.totalMembers}+</span>
              <span className="text-xs font-bold text-slate-400 block">Student Innovators</span>
            </div>
            <div>
              <span className="text-2xl sm:text-3xl font-black text-emerald-400">{stats.totalProjects}</span>
              <span className="text-xs font-bold text-slate-400 block">Hardware Prototypes</span>
            </div>
            <div>
              <span className="text-2xl sm:text-3xl font-black text-indigo-400">{stats.uniqueProvinces} / 10</span>
              <span className="text-xs font-bold text-slate-400 block">Provinces Represented</span>
            </div>
          </div>
        </div>

        {/* Smart Recognized Chapter Suggestion Banner */}
        {userChapterMatch && (
          <ChapterAutoSuggestCard
            detection={userChapterMatch}
            userName={profile?.display_name}
            onEnterPortal={handleEnterChapterPortal}
            onOpenReportModal={handleOpenReportModal}
          />
        )}

        {/* Search & Category Filter Bar */}
        <div className="p-6 bg-white rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search chapters by institution (e.g. CUT, UZ, Lomagundi), city, or project keywords..."
                className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            {/* Province Selector */}
            <div className="flex items-center space-x-2 shrink-0">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              <select
                value={selectedProvince}
                onChange={e => setSelectedProvince(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-hidden"
              >
                {provinces.map(p => (
                  <option key={p} value={p}>
                    {p === 'ALL' ? 'All 10 Provinces' : p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Category Chips */}
          <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-none">
            {categoryFilters.map(cat => {
              const Icon = cat.icon;
              const isSelected = selectedCategory === cat.id;

              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={cn(
                    "px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center space-x-2 transition-all shrink-0",
                    isSelected
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-100"
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* View Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-500">View:</span>
            <button
              onClick={() => setViewMode('hierarchy')}
              className={cn(
                'px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-xs',
                viewMode === 'hierarchy'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-emerald-900/20'
                  : 'text-slate-700 hover:bg-slate-100 border border-slate-200'
              )}
            >
              <span className="text-sm">🇿🇼</span>
              <span>National Hierarchy (Province → District → Club)</span>
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all',
                viewMode === 'grid' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid View</span>
            </button>
            <button
              onClick={() => setViewMode('provincial')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all',
                viewMode === 'provincial' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>Provincial Lead Hubs</span>
            </button>
          </div>
        </div>

        {/* Ministries & Youth Authorities Government Updates Bar (User requirement: Ministries for each province e.g. mopse, mhtest, zyc) */}
        <div className="p-4 bg-white rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Landmark className="w-4 h-4" />
              </div>
              <div>
                <span className="font-black text-slate-900 text-xs block">
                  {selectedProvince !== 'ALL'
                    ? `Provincial Ministries & Youth Authorities (${selectedProvince})`
                    : 'Zimbabwe Government Ministries & Youth Authority Partners'}
                </span>
                <span className="text-[11px] text-slate-500">
                  Follow official portals for school robotics curricula, Education 5.0, youth funds, and community tech hubs.
                </span>
              </div>
            </div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">Official Portals</span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {(selectedProvince !== 'ALL' 
              ? getProvincialMinistries(selectedProvince)
              : ZIMBABWE_GOVERNMENT_MINISTRIES
            ).map(m => (
              <a
                key={m.id}
                href={m.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200/80 hover:border-indigo-300 text-slate-700 hover:text-indigo-900 font-bold text-xs transition-all shrink-0"
              >
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-white border border-slate-200">
                  {m.abbreviation}
                </span>
                <span className="truncate max-w-[170px]">{('provincialOffice' in m ? (m as any).provincialOffice : m.name).replace('Ministry of ', '')}</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            ))}
          </div>
        </div>

        {/* Chapters Cards Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-600 border-t-transparent"></div>
          </div>
        ) : filteredChapters.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-3xl border border-dashed border-slate-200 space-y-3">
            <Building2 className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="font-bold text-slate-700 text-base">No YARA Chapters Match Your Filter</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Try adjusting your search query, province, or category selection, or register your school chapter today!
            </p>
            <button
              onClick={() => setRegisterModalOpen(true)}
              className="mt-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs"
            >
              Register This Chapter
            </button>
          </div>
        ) : (
          <>
            {/* === ZIMBABWE NATIONAL HIERARCHY VIEW === */}
            {viewMode === 'hierarchy' && (
              <ZimbabweChapterHierarchy
                chapters={chapters}
                onRequestJoin={(chapterId) => {
                  setJoinPreselectedId(chapterId);
                  setJoinModalOpen(true);
                }}
                onViewChapterDetails={(chap) => {
                  setSelectedChapter(chap);
                }}
              />
            )}

            {/* === GRID VIEW === */}
            {viewMode === 'grid' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredChapters.map(chapter => {
              const catBadgeColor = 
                chapter.category === 'university' ? 'bg-indigo-50 text-indigo-700' :
                chapter.category === 'high_school' ? 'bg-blue-50 text-blue-700' :
                chapter.category === 'primary_school' ? 'bg-emerald-50 text-emerald-700' :
                chapter.category === 'community_youth' ? 'bg-amber-50 text-amber-700' : 'bg-purple-50 text-purple-700';

              const memberCount = chapter.total_members_count || (chapter.members?.length || 0);

              return (
                <div
                  key={chapter.id}
                  className="bg-white rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden group"
                >
                  {/* Card Cover & Header */}
                  <div>
                    <div className="relative h-44 bg-slate-900 overflow-hidden">
                      {chapter.banner_url ? (
                        <img 
                          src={chapter.banner_url} 
                          alt={chapter.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-80"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-r from-slate-950 to-indigo-950 flex items-center justify-center">
                          <Building2 className="w-12 h-12 text-indigo-400/40" />
                        </div>
                      )}

                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between z-10">
                        <div className="flex items-center space-x-1.5">
                          <span className={cn("px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider backdrop-blur-md", catBadgeColor)}>
                            {chapter.category.replace('_', ' ')}
                          </span>
                          {chapter.is_provincial_lead_university && (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 flex items-center space-x-1 shadow-sm">
                              <Landmark className="w-3 h-3" />
                              <span>Provincial Lead</span>
                            </span>
                          )}
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-black/60 text-white backdrop-blur-md">
                          {chapter.code}
                        </span>
                      </div>

                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] font-bold text-white z-10">
                        <span className="flex items-center space-x-1 bg-black/50 px-2 py-0.5 rounded-md backdrop-blur-md">
                          <MapPin className="w-3 h-3 text-amber-400" />
                          <span>{chapter.province}</span>
                        </span>
                        <span className="bg-black/50 px-2 py-0.5 rounded-md backdrop-blur-md flex items-center space-x-1">
                          <Users className="w-3 h-3 text-indigo-300" />
                          <span>{memberCount} Members</span>
                        </span>
                      </div>
                    </div>

                    {/* Content */}
                    <div className="p-6 space-y-3">
                      <div className="flex items-start space-x-3">
                        {chapter.logo_url ? (
                          <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0 shadow-2xs">
                            <img
                              src={chapter.logo_url}
                              alt={`${chapter.name} School Logo`}
                              className="max-w-full max-h-full object-contain"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                        ) : (
                          <div
                            className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0"
                            title="No school logo uploaded yet"
                          >
                            <School className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block truncate">
                            {chapter.institution_or_community}
                          </span>
                          <h3 className="font-black text-slate-900 text-lg group-hover:text-indigo-600 transition-colors line-clamp-2">
                            {chapter.name}
                          </h3>
                          {chapter.motto && (
                            <p className="text-[11px] text-indigo-500 italic mt-0.5">
                              &ldquo;{chapter.motto}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Provincial Hierarchy Note */}
                      {!chapter.is_provincial_lead_university && (
                        <div className="text-[11px] text-slate-500 font-semibold flex items-center space-x-1.5 bg-slate-50 p-2 rounded-xl border border-slate-100">
                          <Landmark className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span className="truncate">
                            Led by: <strong>{chapter.assigned_provincial_university_name || 'Provincial University Lead'}</strong>
                          </span>
                        </div>
                      )}

                      <p className="text-xs text-slate-600 font-medium leading-relaxed line-clamp-2">
                        {chapter.description}
                      </p>

                      {/* Focus Area Tags */}
                      {chapter.focus_areas && chapter.focus_areas.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {chapter.focus_areas.slice(0, 3).map(area => (
                            <span key={area} className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                              #{area}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="p-6 pt-0 border-t border-slate-100 flex items-center justify-between gap-2 mt-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleOpenReportModal(chapter)}
                        className="px-3 py-2 rounded-xl text-slate-600 hover:text-indigo-600 hover:bg-slate-50 text-xs font-bold transition-all flex items-center space-x-1"
                        title="File Secretary Report"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Report</span>
                      </button>
                      {chapter.website_url && (
                        <a
                          href={chapter.website_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 rounded-xl text-slate-600 hover:text-emerald-600 hover:bg-slate-50 text-xs font-bold transition-all flex items-center space-x-1"
                          title="Visit Chapter Website"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>Website</span>
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => { setJoinPreselectedId(chapter.id); setJoinModalOpen(true); }}
                        className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center space-x-1 transition-all"
                        title="Join this chapter"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Join</span>
                      </button>
                      <button
                        onClick={() => setSelectedChapter(chapter)}
                        className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white font-bold text-xs flex items-center space-x-1.5 transition-all shadow-xs"
                      >
                        <span>Explore</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
            )}

            {/* === PROVINCIAL VIEW === */}
            {viewMode === 'provincial' && (
              <div className="space-y-8">
                {Object.entries(
                  filteredChapters.reduce((acc, ch) => {
                    if (!acc[ch.province]) acc[ch.province] = [];
                    acc[ch.province].push(ch);
                    return acc;
                  }, {} as Record<string, Chapter[]>)
                ).sort(([a], [b]) => a.localeCompare(b)).map(([province, provChapters]) => {
                  const leadCh = provChapters.find(c => c.is_provincial_lead_university);
                  const subChapters = provChapters.filter(c => !c.is_provincial_lead_university);
                  const totalMembers = provChapters.reduce((s, c) => s + (c.total_members_count || 0), 0);
                  return (
                    <div key={province} className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
                      {/* Province header */}
                      <div className="bg-gradient-to-r from-indigo-950 to-slate-900 p-5 flex items-center justify-between text-white">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-amber-400 flex items-center justify-center">
                            <MapPin className="w-5 h-5 text-slate-900" />
                          </div>
                          <div>
                            <h3 className="font-black text-base">YARA {province} Province</h3>
                            <p className="text-indigo-300 text-xs">
                              {provChapters.length} chapter{provChapters.length !== 1 ? 's' : ''} • {totalMembers} total members
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-indigo-300 bg-white/10 px-3 py-1.5 rounded-xl">
                          {province}
                        </span>
                      </div>

                      {/* Lead University */}
                      {leadCh && (
                        <div className="p-5 bg-amber-50/60 border-b border-amber-100">
                          <div className="flex items-start gap-3">
                            <div className="w-8 h-8 rounded-xl bg-amber-400 flex items-center justify-center shrink-0">
                              <Landmark className="w-4 h-4 text-slate-900" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-black text-slate-900 text-sm">{leadCh.name}</span>
                                <span className="px-2 py-0.5 bg-amber-200 text-amber-900 text-[10px] font-black rounded-full">Provincial Lead University</span>
                              </div>
                              {leadCh.motto && <p className="text-xs text-amber-700 italic mt-0.5">&ldquo;{leadCh.motto}&rdquo;</p>}
                              <div className="flex items-center gap-4 mt-1">
                                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                                  <Users className="w-3 h-3" />{leadCh.total_members_count} members
                                </span>
                                {leadCh.website_url && (
                                  <a href={leadCh.website_url} target="_blank" rel="noopener noreferrer"
                                    className="text-[11px] text-emerald-600 font-bold flex items-center gap-1 hover:underline">
                                    <Globe className="w-3 h-3" />Website
                                  </a>
                                )}
                              </div>
                            </div>
                            <div className="flex gap-2 shrink-0">
                              <button onClick={() => { setJoinPreselectedId(leadCh.id); setJoinModalOpen(true); }}
                                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs flex items-center gap-1 transition-all">
                                <UserPlus className="w-3 h-3" /><span>Join</span>
                              </button>
                              <button onClick={() => setSelectedChapter(leadCh)}
                                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white font-bold text-xs flex items-center gap-1 transition-all">
                                <span>View</span><ArrowUpRight className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Sub-chapters */}
                      {subChapters.length > 0 && (
                        <div className="divide-y divide-slate-100">
                          <div className="px-5 py-3 bg-slate-50">
                            <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">
                              Sub-Chapters ({subChapters.length})
                            </span>
                          </div>
                          {subChapters.map(ch => (
                            <div key={ch.id} className="p-4 flex items-center gap-3 hover:bg-slate-50/50 transition">
                              <div className={cn(
                                'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                                ch.category === 'high_school' ? 'bg-blue-100' :
                                ch.category === 'primary_school' ? 'bg-emerald-100' :
                                ch.category === 'community_youth' ? 'bg-amber-100' : 'bg-purple-100'
                              )}>
                                {
                                  ch.category === 'high_school' ? <School className="w-4 h-4 text-blue-600" /> :
                                  ch.category === 'primary_school' ? <BookOpen className="w-4 h-4 text-emerald-600" /> :
                                  ch.category === 'community_youth' ? <Users className="w-4 h-4 text-amber-600" /> :
                                  <Cpu className="w-4 h-4 text-purple-600" />
                                }
                              </div>
                              <div className="flex-1 min-w-0">
                                <span className="font-bold text-slate-900 text-sm block truncate">{ch.name}</span>
                                <div className="flex items-center gap-3 mt-0.5">
                                  <span className="text-[10px] text-slate-400 capitalize">{ch.category.replace('_', ' ')}</span>
                                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                    <Users className="w-2.5 h-2.5" />{ch.total_members_count} members
                                  </span>
                                  {ch.motto && <span className="text-[10px] text-indigo-400 italic hidden sm:block truncate">&ldquo;{ch.motto}&rdquo;</span>}
                                </div>
                              </div>
                              <div className="flex gap-2 shrink-0">
                                {ch.website_url && (
                                  <a href={ch.website_url} target="_blank" rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition"
                                    title="Website">
                                    <Globe className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                <button onClick={() => { setJoinPreselectedId(ch.id); setJoinModalOpen(true); }}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center gap-1 transition-all">
                                  <UserPlus className="w-3 h-3" /><span>Join</span>
                                </button>
                                <button onClick={() => setSelectedChapter(ch)}
                                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-600 hover:text-white text-slate-700 font-bold text-xs flex items-center gap-1 transition-all">
                                  <span>View</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

      </div>

      {/* Chapter Detail Modal */}
      <AnimatePresence>
        {selectedChapter && (
          <ChapterDetailModal
            chapter={selectedChapter}
            isAdmin={isAdmin}
            currentUserEmail={profile?.email || user?.email}
            onClose={() => setSelectedChapter(null)}
            onOpenReportModal={(chap) => handleOpenReportModal(chap)}
            onChapterUpdated={(updatedChap) => {
              setSelectedChapter(updatedChap);
              fetchChapterData();
            }}
            onChapterDeleted={() => {
              setSelectedChapter(null);
              fetchChapterData();
            }}
          />
        )}
      </AnimatePresence>

      {/* Secretary Report Submission Modal */}
      <AnimatePresence>
        {reportModalOpen && (
          <SecretaryReportModal
            chapters={chapters}
            preselectedChapter={reportChapter}
            currentUserEmail={profile?.email || user?.email}
            currentUserName={profile?.display_name}
            isAdmin={isAdmin}
            onClose={() => {
              setReportModalOpen(false);
              setReportChapter(null);
            }}
            onReportSubmitted={() => {
              fetchChapterData();
            }}
          />
        )}
      </AnimatePresence>

      {/* Chapter Registration Modal */}
      <AnimatePresence>
        {registerModalOpen && (
          <ChapterRegistrationModal
            isOpen={registerModalOpen}
            onClose={() => setRegisterModalOpen(false)}
            onSuccess={(newReq) => {
              fetchChapterData();
            }}
          />
        )}
      </AnimatePresence>

      {/* Join Chapter Modal */}
      <AnimatePresence>
        {joinModalOpen && (
          <JoinChapterModal
            isOpen={joinModalOpen}
            onClose={() => { setJoinModalOpen(false); setJoinPreselectedId(undefined); }}
            preselectedChapterId={joinPreselectedId}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
