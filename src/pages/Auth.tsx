import React, { useState, useEffect } from 'react';
import { useNavigate, Navigate, useSearchParams } from 'react-router-dom';
import { supabase, clearStaleSupabaseAuth, safeSignOut } from '../lib/supabase';
import { useAuth } from '../components/AuthContext';
import { LogIn, UserPlus, Github, Mail, Lock, User, ArrowRight, Loader2, Lightbulb, Users, DollarSign, School, GraduationCap, Award, Globe, Building2, MapPin, HeartHandshake, CheckCircle2, ShieldCheck } from 'lucide-react';
import { ASSETS } from '../constants/assets';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import {
  checkEquityScholarshipEligibility,
  getUnderservedSchools,
  getUnderservedRegions,
  UnderservedSchool,
  UnderservedRegion
} from '../services/equityService';
import { AFRICAN_COUNTRIES, ZIMBABWE_PROVINCES, POPULAR_ZIM_SCHOOLS } from '../constants/locationsData';
import { sendWelcomeEmail } from '../services/emailService';
import { getChapters, createChapter } from '../services/chaptersService';
import { Chapter } from '../types/chapters';

import ForgotPasswordModal from '../components/auth/ForgotPasswordModal';

export default function Auth() {
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect') || '';
  const safeRedirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '';
  const [isLogin, setIsLogin] = useState(() => searchParams.get('mode') !== 'register');
  const [selectedPortal, setSelectedPortal] = useState<'member' | 'admin' | 'mentor'>('member');
  const [loginMethod, setLoginMethod] = useState<'memberId' | 'email'>('memberId');
  const [memberId, setMemberId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [registeredMemberId, setRegisteredMemberId] = useState('');
  const [registeredPosition, setRegisteredPosition] = useState('');
  const [role, setRole] = useState<'innovator' | 'mentor' | 'teacher' | 'admin'>('innovator');
  const [gender, setGender] = useState<'girl' | 'boy'>('girl');
  const [tier, setTier] = useState<'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6'>('T2');

  // Categorisation & Geographical Details
  const [country, setCountry] = useState('Zimbabwe');
  const [province, setProvince] = useState('Mashonaland West');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [ward, setWard] = useState('');
  const [schoolInstitution, setSchoolInstitution] = useState('');
  const [locationRegion, setLocationRegion] = useState('');
  const [disabilityType, setDisabilityType] = useState<'none' | 'visual' | 'hearing' | 'motor' | 'cognitive_dyslexia' | 'other'>('none');
  const [equityEligibility, setEquityEligibility] = useState<{ isEligible: boolean; reason: string }>({ isEligible: false, reason: '' });
  const [underservedSchools, setUnderservedSchools] = useState<UnderservedSchool[]>([]);
  const [underservedRegions, setUnderservedRegions] = useState<UnderservedRegion[]>([]);
  const [loading, setLoading] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [signupHasSession, setSignupHasSession] = useState(false);
  const [error, setError] = useState('');
  const [publicConsent, setPublicConsent] = useState(true);
  // Mandatory Chapter Selection or New Chapter Creation on Registration
  const [availableChapters, setAvailableChapters] = useState<Chapter[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [createNewChapterMode, setCreateNewChapterMode] = useState<boolean>(false);
  const [newChapterName, setNewChapterName] = useState<string>('');
  const [newChapterCategory, setNewChapterCategory] = useState<'university' | 'high_school' | 'primary_school' | 'community'>('high_school');
  const [courseFee, setCourseFee] = useState({ amount: 0, currency: 'USD', message: 'Platform access and premium training fees are updated by administrators or confirmed upon inquiry.' });
  const navigate = useNavigate();
  const { user, profile, isAuthReady, loginAsGuest } = useAuth();

  useEffect(() => {
    const fetchSettings = async () => {
      const { data } = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', 'course_fee')
        .single();

      if (data?.value) {
        setCourseFee(data.value);
      }
    };
    fetchSettings();

    // Fetch underserved schools & regions for autocomplete
    const loadEquityData = async () => {
      try {
        const [schools, regions] = await Promise.all([
          getUnderservedSchools(),
          getUnderservedRegions()
        ]);
        setUnderservedSchools(schools);
        setUnderservedRegions(regions);
      } catch (e) {
        console.warn('Could not load equity registries:', e);
      }
    };
    loadEquityData();

    // Load all existing YARA/YARIA chapters so every registering member can select or create their chapter
    const loadChaptersList = async () => {
      try {
        const list = await getChapters();
        setAvailableChapters(list || []);
      } catch (e) {
        console.warn('Could not load chapters for registration:', e);
      }
    };
    loadChaptersList();
  }, []);

  // Check equity scholarship eligibility live as user types
  useEffect(() => {
    if (isLogin) return;
    const verifyEligibility = async () => {
      if (!email && !schoolInstitution && !locationRegion) {
        setEquityEligibility({ isEligible: false, reason: '' });
        return;
      }
      const res = await checkEquityScholarshipEligibility({
        email,
        school: schoolInstitution,
        location: locationRegion
      });
      setEquityEligibility({ isEligible: res.isEligible, reason: res.reason });
    };

    const timer = setTimeout(verifyEligibility, 300);
    return () => clearTimeout(timer);
  }, [email, schoolInstitution, locationRegion, isLogin]);

  if (isAuthReady && user && !showSuccessModal) {
    if (safeRedirect) {
      return <Navigate to={safeRedirect} replace />;
    }
    const userRole = profile?.role || user.user_metadata?.role;
    const userEmail = (user.email || '').toLowerCase().trim();
    const isAdmin = userRole === 'admin' ||
      userEmail === 'manongwasimbarashe394@gmail.com' ||
      userEmail === 'goyaracorp@gmail.com';
    const isMentor = userRole === 'mentor' || isAdmin;

    if (selectedPortal === 'admin') {
      if (isAdmin) return <Navigate to="/admin" />;
    } else if (selectedPortal === 'mentor') {
      if (isMentor) return <Navigate to="/mentor-dashboard" />;
    } else {
      if (isAdmin) return <Navigate to="/admin" />;
      if (isMentor) return <Navigate to="/mentor-dashboard" />;
      if (userRole === 'teacher') return <Navigate to="/educator-portal" />;
      return <Navigate to="/learn" />;
    }
  }

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      setError(err.message || 'Google authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      if (isLogin) {
        let loginEmail = email.trim();

        if (loginMethod === 'memberId') {
          // 1. Look up email by Member ID
          const cleanMemberId = memberId.trim();
          if (!cleanMemberId) {
            throw new Error('Please enter your Member ID (e.g. YARA-2026-XXXX).');
          }

          try {
            const { data: profileData, error: lookupError } = await supabase
              .from('profiles')
              .select('email, is_halted, role, tier')
              .ilike('member_id', cleanMemberId)
              .maybeSingle();

            if (lookupError || !profileData || !profileData.email) {
              throw new Error('Member ID not found. Please verify your ID or switch to Email login.');
            }

            if (profileData.is_halted) {
              throw new Error('Your account has been temporarily halted by an administrator. Please contact support.');
            }

            loginEmail = profileData.email;
          } catch (err: any) {
            throw new Error(err.message || 'Could not verify Member ID. Please use your Email address to sign in.');
          }
        }

        // 2. Sign in with password with safety
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: loginEmail,
          password
        });

        if (signInError) throw signInError;

        if (signInData.user) {
          // Look up user role directly from database to avoid stale JWT metadata latency
          let resolvedRole = signInData.user.user_metadata?.role;
          try {
            const { data: dbProfile } = await supabase
              .from('profiles')
              .select('role')
              .eq('id', signInData.user.id)
              .maybeSingle();
            if (dbProfile?.role) resolvedRole = dbProfile.role;
          } catch { }

          const userEmail = (signInData.user.email || '').toLowerCase().trim();
          const isAdmin = userEmail === 'manongwasimbarashe394@gmail.com' ||
            userEmail === 'goyaracorp@gmail.com' ||
            resolvedRole === 'admin';
          const isMentor = resolvedRole === 'mentor' || isAdmin;

          // Enforce 3-Portal Authorization & Redirection
          if (selectedPortal === 'admin') {
            if (!isAdmin) {
              await safeSignOut();
              throw new Error('Access Denied: The Admin Portal is restricted to assigned YARA administrators only.');
            }
            navigate('/admin');
            return;
          }

          if (selectedPortal === 'mentor') {
            if (!isMentor) {
              await safeSignOut();
              throw new Error('Access Denied: Your account is not registered as a YARA Mentor. Please select the General Member Portal.');
            }
            navigate('/mentor-dashboard');
            return;
          }

          // General Member Portal
          if (safeRedirect) {
            navigate(safeRedirect);
            return;
          }
          if (isAdmin) {
            navigate('/admin');
            return;
          }
          if (isMentor) {
            navigate('/mentor-dashboard');
            return;
          }
          if (resolvedRole === 'teacher' || signInData.user.user_metadata?.tier === 'T1') {
            navigate('/educator-portal');
            return;
          }
          navigate('/learn');
          return;
        }
      } else {
        // Sign Up Flow - Restricted Admin Access
        if (!publicConsent) {
          setError('You must consent to your name/username and chapter directory visibility to register.');
          setLoading(false);
          return;
        }

        // Enforce mandatory Chapter selection OR Create New Chapter if not listed
        if (!createNewChapterMode && !selectedChapterId) {
          setError('Please select your YARA/YARIA Chapter, or choose "Create New Chapter" if your chapter does not exist yet.');
          setLoading(false);
          return;
        }
        if (createNewChapterMode && !newChapterName.trim()) {
          setError('Please enter the name of the new chapter you want to create.');
          setLoading(false);
          return;
        }

        let resolvedChapterId = selectedChapterId;
        let resolvedChapterName =
          availableChapters.find(c => c.id === selectedChapterId)?.name || '';

        if (createNewChapterMode) {
          try {
            const cleanChapterTitle = newChapterName.trim();
            const shortCode = `YARA-${cleanChapterTitle
              .replace(/[^A-Za-z0-9]/g, '')
              .slice(0, 4)
              .toUpperCase() || 'NEW'}-${Math.floor(10 + Math.random() * 89)}`;
            const created = await createChapter({
              name: cleanChapterTitle,
              code: shortCode,
              category: newChapterCategory,
              institution_or_community: schoolInstitution.trim() || cleanChapterTitle,
              province: province.trim() || 'Mashonaland West',
              district_or_city: [district.trim(), city.trim()].filter(Boolean).join(', ') || province.trim() || 'Zimbabwe',
              description: `Official chapter founded during member registration by ${displayName.trim() || email}.`,
              motto: 'Your Potential. Your Pathway. Your Future.',
              status: 'active',
              approval_status: 'pending'
            } as any);
            resolvedChapterId = created.id;
            resolvedChapterName = created.name;
            setAvailableChapters(prev => [created, ...prev]);
          } catch (chapErr) {
            console.warn('Chapter creation fallback:', chapErr);
            resolvedChapterName = newChapterName.trim();
          }
        }

        const cleanEmail = email.trim().toLowerCase();
        const ASSIGNED_ADMIN_EMAILS = [
          'manongwasimbarashe394@gmail.com',
          'goyaracorp@gmail.com'
        ];
        const isAdminUser = ASSIGNED_ADMIN_EMAILS.includes(cleanEmail);
        const finalRole = isAdminUser ? 'admin' : (role === 'admin' ? 'innovator' : role);
        const resolvedTier = finalRole === 'teacher' ? 'T1' : (finalRole === 'mentor' || finalRole === 'admin' ? null : tier);
        const generatedMemberId = `YARA-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

        const effectiveLoc = [ward, city, district, province, country].filter(Boolean).join(', ');

        // Verify Equity Scholarship Eligibility
        const eligibilityCheck = await checkEquityScholarshipEligibility({
          email: cleanEmail,
          school: schoolInstitution,
          location: effectiveLoc || locationRegion
        });

        const isFreeAccessGrantee = eligibilityCheck.isEligible || isAdminUser || finalRole === 'teacher' || finalRole === 'admin';

        const { data, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              display_name: displayName.trim(),
              role: finalRole,
              gender: gender,
              tier: resolvedTier,
              educational_level: finalRole === 'teacher' ? 'teacher' : (finalRole === 'admin' ? 'tertiary' : undefined),
              member_id: generatedMemberId,
              country: country.trim() || 'Zimbabwe',
              province: province.trim() || 'National',
              district: district.trim() || undefined,
              city: city.trim() || undefined,
              ward: ward.trim() || undefined,
              community: ward.trim() || undefined,
              school_institution: schoolInstitution.trim() || resolvedChapterName || undefined,
              chapter_id: resolvedChapterId || undefined,
              chapter_name: resolvedChapterName || undefined,
              location_region: effectiveLoc || locationRegion.trim() || undefined,
              disability_type: disabilityType,
              public_consent: publicConsent,
              public_directory_consent: publicConsent,
              display_name_public_consent: publicConsent,
              is_fee_exempt: isFreeAccessGrantee,
              is_underserved_scholarship: eligibilityCheck.isEligible,
              underserved_scholarship_reason: eligibilityCheck.isEligible ? eligibilityCheck.reason : undefined,
            },
          },
        });

        if (signUpError) throw signUpError;

        if (data.user) {
          // Asynchronously upsert profile to ensure all fields are persisted
          try {
            await supabase.from('profiles').upsert({
              id: data.user.id,
              display_name: displayName.trim(),
              email: cleanEmail,
              role: finalRole,
              gender: gender,
              social_links: { gender: gender },
              accessibility_preferences: { gender: gender },
              tier: resolvedTier,
              educational_level: finalRole === 'teacher' ? 'teacher' : (finalRole === 'admin' ? 'tertiary' : (tier === 'T6' ? 'tertiary' : 'junior')),
              member_id: generatedMemberId,
              country: country.trim() || 'Zimbabwe',
              province: province.trim() || 'National',
              district: district.trim() || null,
              city: city.trim() || null,
              ward: ward.trim() || null,
              community: ward.trim() || null,
              school_institution: schoolInstitution.trim() || resolvedChapterName || null,
              chapter_position: resolvedChapterName ? `Member — ${resolvedChapterName}` : null,
              location_region: effectiveLoc || locationRegion.trim() || null,
              disability_type: disabilityType,
              public_consent: publicConsent,
              is_fee_exempt: isFreeAccessGrantee,
              is_underserved_scholarship: eligibilityCheck.isEligible,
              underserved_scholarship_reason: eligibilityCheck.isEligible ? eligibilityCheck.reason : null,
              registration_paid: isFreeAccessGrantee,
              trial_ends_at: new Date(Date.now() + (isFreeAccessGrantee ? 20 * 365 : 4) * 24 * 60 * 60 * 1000).toISOString(),
              subscription_expires_at: new Date(Date.now() + (isFreeAccessGrantee ? 20 * 365 : 30) * 24 * 60 * 60 * 1000).toISOString(),
              is_halted: false,
            }, { onConflict: 'id' });
          } catch (e) {
            console.warn('Profile upsert warning:', e);
          }

          const positionLabel = finalRole === 'teacher' ? 'Robotics Educator' : (finalRole === 'mentor' ? 'STEM Mentor' : (finalRole === 'admin' ? 'Administrator' : `Student Innovator (${resolvedTier})`));
          setRegisteredMemberId(generatedMemberId);
          setRegisteredPosition(positionLabel);

          // Asynchronously dispatch Welcome Induction Email with position, member ID, special thanks, and official logo
          try {
            await sendWelcomeEmail({
              toEmail: cleanEmail,
              recipientName: displayName.trim(),
              memberId: generatedMemberId,
              position: positionLabel,
              schoolOrInstitution: schoolInstitution.trim() || undefined,
              province: province.trim() || 'Zimbabwe',
              specialThanksMessage: `Special Thanks from the National Directorate: Thank you, ${displayName.trim()}, for joining the Young Africans Robotics Association! Your enthusiasm and commitment to robotics, STEM, and artificial intelligence empower Zimbabwe and Africa's next generation of technological builders.`
            });
          } catch (mailErr) {
            console.warn('Welcome email dispatch warning:', mailErr);
          }

          // If session is immediately active (email confirmation off) and user is admin, navigate directly to /admin
          if (data.session && finalRole === 'admin') {
            navigate('/admin');
            return;
          }

          const hasImmediateSession = !!data.session;
          setSignupHasSession(hasImmediateSession);
          setShowSuccessModal(true);
          return;
        }
      }

      if (role === 'teacher') {
        navigate('/educator-portal');
      } else {
        navigate('/learn');
      }
    } catch (err: any) {
      console.warn('Authentication error:', err);
      const msg = err?.message || '';
      if (msg.includes('Invalid login credentials')) {
        setError('Invalid email/Member ID or password. Please try again.');
      } else if (msg.includes('User already registered')) {
        setError('This email is already registered. Please log in instead.');
      } else if (msg.includes('rate limit') || msg.includes('Too many requests')) {
        setError('Too many attempts. Please wait a minute and try again.');
      } else {
        setError(msg || 'An error occurred during authentication. Please check your connection.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetSession = async () => {
    if (confirm('This will clear all local session data and log you out. Continue?')) {
      localStorage.clear();
      sessionStorage.clear();
      await safeSignOut();
      window.location.reload();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 md:p-8">
      <div className="max-w-4xl w-full bg-white rounded-[2.5rem] shadow-2xl shadow-indigo-100 overflow-hidden flex flex-col md:flex-row min-h-[600px]">
        {/* Left Side: Branding & Info */}
        <div className="md:w-1/2 bg-indigo-600 p-12 text-white flex flex-col justify-between relative overflow-hidden">
          <div className="absolute inset-0 z-0 opacity-20">
            <img src={ASSETS.AUTH_HERO_BG} alt="Background" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-32 -mt-32 blur-3xl animate-pulse" />
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-400/20 rounded-full -ml-32 -mb-32 blur-3xl animate-pulse" />

          <div className="relative z-10">
            <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center mb-8 overflow-hidden shadow-xl">
              {ASSETS.LOGO ? (
                <img src={ASSETS.LOGO} alt="YARA" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <span className="text-3xl font-black tracking-tighter text-indigo-600">Y</span>
              )}
            </div>
            <h1 className="text-4xl font-bold tracking-tight mb-4 leading-tight">
              Empowering the next generation of <span className="text-indigo-200">African Innovators.</span>
            </h1>
            <p className="text-indigo-100 text-lg font-medium leading-relaxed opacity-90">
              Join YARA to collaborate, share ideas, and find mentorship in robotics and tech.
            </p>
          </div>

          <div className="relative z-10 mt-12 space-y-6">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 rounded-full bg-indigo-500/30 flex items-center justify-center backdrop-blur-sm">
                <Lightbulb className="w-6 h-6 text-indigo-100" />
              </div>
              <div>
                <p className="font-bold text-white">Share Ideas</p>
                <p className="text-sm text-indigo-100 opacity-80">Collaborate with peers across the continent.</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 rounded-full bg-indigo-500/30 flex items-center justify-center backdrop-blur-sm">
                <Users className="w-6 h-6 text-indigo-100" />
              </div>
              <div>
                <p className="font-bold text-white">Find Mentors</p>
                <p className="text-sm text-indigo-100 opacity-80">Get guidance from industry experts.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Auth Form */}
        <div className="md:w-1/2 p-12 flex flex-col justify-center">
          <div className="mb-10 flex justify-between items-center">
            <h2 className="text-3xl font-bold text-slate-900 tracking-tight">
              {isLogin ? 'Welcome Back' : 'Create Account'}
            </h2>
            {!isLogin && (
              <p className="text-sm text-slate-500 mt-2">
                After signing up, please contact an admin to pay and receive your Member ID.
              </p>
            )}
            <button
              onClick={() => setIsLogin(!isLogin)}
              className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
            >
              {isLogin ? 'Sign Up' : 'Log In'}
            </button>
          </div>

          <AnimatePresence mode="wait">
            <motion.form
              key={isLogin ? 'login' : 'signup'}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              onSubmit={handleSubmit}
              className="space-y-5"
            >
              {isLogin ? (
                <div className="space-y-5">
                  {/* 3 Dedicated Portals Selection */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                      Select Access Portal
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPortal('member')}
                        className={cn(
                          "p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between",
                          selectedPortal === 'member'
                            ? "bg-indigo-50/80 border-indigo-600 shadow-sm"
                            : "bg-slate-50 border-slate-200 hover:border-slate-300"
                        )}
                      >
                        <GraduationCap className={cn("w-5 h-5 mb-1", selectedPortal === 'member' ? "text-indigo-600" : "text-slate-500")} />
                        <div>
                          <div className={cn("text-xs font-bold", selectedPortal === 'member' ? "text-indigo-950" : "text-slate-700")}>General Member</div>
                          <div className="text-[10px] text-slate-500 leading-tight">LMS & Academy</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedPortal('mentor')}
                        className={cn(
                          "p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between",
                          selectedPortal === 'mentor'
                            ? "bg-amber-50/80 border-amber-600 shadow-sm"
                            : "bg-slate-50 border-slate-200 hover:border-slate-300"
                        )}
                      >
                        <Award className={cn("w-5 h-5 mb-1", selectedPortal === 'mentor' ? "text-amber-600" : "text-slate-500")} />
                        <div>
                          <div className={cn("text-xs font-bold", selectedPortal === 'mentor' ? "text-amber-950" : "text-slate-700")}>Mentor Portal</div>
                          <div className="text-[10px] text-slate-500 leading-tight">Sessions & Stipends</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedPortal('admin')}
                        className={cn(
                          "p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between",
                          selectedPortal === 'admin'
                            ? "bg-red-50/80 border-red-600 shadow-sm"
                            : "bg-slate-50 border-slate-200 hover:border-slate-300"
                        )}
                      >
                        <ShieldCheck className={cn("w-5 h-5 mb-1", selectedPortal === 'admin' ? "text-red-600" : "text-slate-500")} />
                        <div>
                          <div className={cn("text-xs font-bold", selectedPortal === 'admin' ? "text-red-950" : "text-slate-700")}>Admin Portal</div>
                          <div className="text-[10px] text-slate-500 leading-tight">Assigned Admins</div>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center space-x-4 mb-2">
                    <button
                      type="button"
                      onClick={() => setLoginMethod('memberId')}
                      className={cn(
                        "flex-1 py-2 text-xs font-bold uppercase tracking-widest rounded-xl transition-all border-2",
                        loginMethod === 'memberId' ? "bg-indigo-600 border-indigo-600 text-white" : "bg-slate-50 border-slate-100 text-slate-500"
                      )}
                    >
                      Member ID
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoginMethod('email')}
                      className={cn(
                        "flex-1 py-2 text-xs font-bold uppercase tracking-widest rounded-xl transition-all border-2",
                        loginMethod === 'email' ? "bg-indigo-600 border-indigo-600 text-white" : "bg-slate-50 border-slate-100 text-slate-500"
                      )}
                    >
                      Email
                    </button>
                  </div>

                  {loginMethod === 'memberId' ? (
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-slate-700 ml-1 uppercase tracking-wider">Member ID</label>
                      <div className="relative group">
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                        <input
                          type="text"
                          required
                          value={memberId}
                          onChange={(e) => setMemberId(e.target.value)}
                          className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all text-slate-900 font-medium pl-12"
                          placeholder="YARA-2026-0001"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-slate-700 ml-1 uppercase tracking-wider">Email Address</label>
                      <div className="relative group">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all text-slate-900 font-medium pl-12"
                          placeholder="name@example.com"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 ml-1 uppercase tracking-wider">Full Name</label>
                  <div className="relative group">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all text-slate-900 font-medium pl-12"
                      placeholder="Enter your name"
                    />
                  </div>
                </div>
              )}

              {!isLogin && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between ml-1">
                    <label className="text-sm font-bold text-slate-700 uppercase tracking-wider">
                      Gender / Equality Identification
                    </label>
                    <span className="text-[10px] font-bold text-pink-600 bg-pink-50 px-2 py-0.5 rounded-full border border-pink-200">
                      50/50 Gender Parity
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setGender('girl')}
                      className={`py-3.5 px-4 rounded-2xl border-2 flex items-center justify-center gap-2 font-bold text-xs transition-all cursor-pointer ${gender === 'girl'
                        ? 'bg-pink-500 text-white border-pink-500 shadow-md shadow-pink-500/20'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      <span className="text-base">👧</span>
                      <span>Girl / Female</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGender('boy')}
                      className={`py-3.5 px-4 rounded-2xl border-2 flex items-center justify-center gap-2 font-bold text-xs transition-all cursor-pointer ${gender === 'boy'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-600/20'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      <span className="text-base">👦</span>
                      <span>Boy / Male</span>
                    </button>
                  </div>
                </div>
              )}

              {!isLogin && (
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 ml-1 uppercase tracking-wider">Email Address</label>
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all text-slate-900 font-medium pl-12"
                      placeholder="name@example.com"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex justify-between items-center ml-1">
                  <label className="text-sm font-bold text-slate-700 uppercase tracking-wider">Password</label>
                  {isLogin && (
                    <button
                      type="button"
                      onClick={() => setShowForgotPassword(true)}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:underline transition-all"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="relative group">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all text-slate-900 font-medium pl-12"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              {/* Equity & Underserved Location / School Fields (Sign Up) */}
              {!isLogin && (
                <>
                  {/* Live Free Access Scholarship Alert Banner */}
                  {equityEligibility.isEligible && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-cyan-500/10 border-2 border-emerald-500/40 rounded-2xl p-3.5 flex items-start gap-3 text-emerald-900"
                    >
                      <div className="p-1.5 bg-emerald-500 text-white rounded-xl shrink-0 mt-0.5 shadow-md shadow-emerald-500/20">
                        <HeartHandshake className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-black text-xs text-emerald-800 flex items-center gap-1.5">
                          <span>🎉 100% Free Lifetime Access Applied ($0.00)</span>
                        </p>
                        <p className="text-[11px] text-emerald-700 font-medium leading-relaxed mt-0.5">
                          {equityEligibility.reason} — You qualify for the YARA Equity & Underserved Area Scholarship. All platform fees are completely waived!
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {/* GEOGRAPHICAL & INSTITUTIONAL CATEGORISATION */}
                  <div className="p-4 bg-slate-50 border border-slate-200/90 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-purple-600" />
                        <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                          Geographical Location &amp; School Categorisation
                        </span>
                      </div>
                      <span className="text-[10px] text-purple-700 font-bold bg-purple-100 px-2 py-0.5 rounded-full">
                        Continental Directory
                      </span>
                    </div>

                    {/* Country & Province */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                          Country *
                        </label>
                        <select
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-hidden focus:border-indigo-600"
                        >
                          {AFRICAN_COUNTRIES.map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                          Province / State *
                        </label>
                        {country === 'Zimbabwe' ? (
                          <select
                            value={province}
                            onChange={(e) => {
                              setProvince(e.target.value);
                              setDistrict('');
                              setCity('');
                            }}
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-hidden focus:border-indigo-600"
                          >
                            {Object.keys(ZIMBABWE_PROVINCES).map(p => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={province}
                            onChange={(e) => setProvince(e.target.value)}
                            placeholder="State / Province / Region"
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-hidden focus:border-indigo-600"
                          />
                        )}
                      </div>
                    </div>

                    {/* District & City / Town */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                          District *
                        </label>
                        <input
                          type="text"
                          list="district-options"
                          value={district}
                          onChange={(e) => setDistrict(e.target.value)}
                          placeholder="e.g. Makonde, Binga, Mwenezi, Goromonzi..."
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-hidden focus:border-indigo-600"
                        />
                        <datalist id="district-options">
                          {ZIMBABWE_PROVINCES[province]?.districts.map(d => (
                            <option key={d} value={d} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                          City / Town *
                        </label>
                        <input
                          type="text"
                          list="city-options"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="e.g. Chinhoyi, Harare, Bulawayo, Gweru..."
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-hidden focus:border-indigo-600"
                        />
                        <datalist id="city-options">
                          {ZIMBABWE_PROVINCES[province]?.cities.map(c => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    {/* Community / Ward & School */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                          Community / Ward (if applicable)
                        </label>
                        <input
                          type="text"
                          value={ward}
                          onChange={(e) => setWard(e.target.value)}
                          placeholder="e.g. Ward 4, Alaska, Epworth, Mucheke..."
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-hidden focus:border-indigo-600"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1 flex items-center justify-between">
                          <span>School / Institution *</span>
                          <span className="text-[9px] text-indigo-600 font-semibold">Priority free access</span>
                        </label>
                        <input
                          type="text"
                          list="schools-datalist"
                          value={schoolInstitution}
                          onChange={(e) => setSchoolInstitution(e.target.value)}
                          placeholder="e.g. Nemakonde High, Kutama College..."
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-hidden focus:border-indigo-600"
                        />
                        <datalist id="schools-datalist">
                          {POPULAR_ZIM_SCHOOLS.map(s => (
                            <option key={s} value={s} />
                          ))}
                          {underservedSchools.map(s => (
                            <option key={s.id} value={s.name}>{s.district}, {s.province}</option>
                          ))}
                        </datalist>
                      </div>
                    </div>
                  </div>

                  {/* Mandatory Chapter Selection or Create New Chapter */}
                  <div className="p-4 rounded-2xl bg-indigo-50/70 border-2 border-indigo-200/80 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-indigo-700" />
                        <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                          Your YARA / YARIA Chapter *
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCreateNewChapterMode(prev => !prev);
                          setError('');
                        }}
                        className="text-[11px] font-black text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
                      >
                        {createNewChapterMode ? '← Select Existing Chapter' : '+ Create New Chapter'}
                      </button>
                    </div>

                    {!createNewChapterMode ? (
                      <div className="space-y-2">
                        <select
                          required
                          value={selectedChapterId}
                          onChange={(e) => {
                            if (e.target.value === '__CREATE_NEW__') {
                              setCreateNewChapterMode(true);
                              setSelectedChapterId('');
                            } else {
                              setSelectedChapterId(e.target.value);
                            }
                          }}
                          className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 focus:outline-hidden focus:border-indigo-600"
                        >
                          <option value="">-- Select your Chapter (Required) --</option>
                          {availableChapters.map(ch => (
                            <option key={ch.id} value={ch.id}>
                              {ch.name} ({ch.province})
                            </option>
                          ))}
                          <option value="__CREATE_NEW__">
                            + My chapter is not listed — Create a New Chapter
                          </option>
                        </select>
                        <p className="text-[11px] text-slate-600">
                          Every member belongs to a chapter. Can&apos;t find your school, university, or community chapter? Click <strong>+ Create New Chapter</strong> above.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div>
                          <label className="text-[11px] font-bold text-slate-700 block mb-1">
                            New Chapter Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={newChapterName}
                            onChange={(e) => setNewChapterName(e.target.value)}
                            placeholder="e.g. YARA Chinhoyi High School Chapter"
                            className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-hidden focus:border-indigo-600"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-700 block mb-1">
                            Chapter Type *
                          </label>
                          <select
                            value={newChapterCategory}
                            onChange={(e) => setNewChapterCategory(e.target.value as any)}
                            className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-hidden focus:border-indigo-600"
                          >
                            <option value="high_school">Secondary / High School Chapter</option>
                            <option value="primary_school">Primary School Chapter</option>
                            <option value="university">University / College Chapter</option>
                            <option value="community">Community / Rural Digital Hub Chapter</option>
                          </select>
                        </div>
                        <p className="text-[10px] text-indigo-800 font-semibold">
                          Your new chapter will be registered immediately in the directory and linked to your member profile.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Disability & Assistive Support (Leave No One Behind) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 ml-1 uppercase tracking-wider flex items-center gap-1">
                      <span className="text-xs">♿</span>
                      <span>Disability & Assistive Support (Optional)</span>
                    </label>
                    <select
                      value={disabilityType}
                      onChange={(e) => setDisabilityType(e.target.value as any)}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all text-slate-800 font-medium text-xs"
                    >
                      <option value="none">No assistive accommodations needed</option>
                      <option value="visual">Visual Impairment (Screen reader / High contrast support)</option>
                      <option value="hearing">Hearing Impairment (Deaf / Hard of hearing - Visual captions)</option>
                      <option value="motor">Motor Impairment (Keyboard navigation / Large touch controls)</option>
                      <option value="cognitive_dyslexia">Learning / Dyslexia (Reading ruler / Dyslexic font)</option>
                      <option value="other">Other specialized assistive accommodation</option>
                    </select>
                  </div>
                </>
              )}

              {!isLogin && (
                <div className="space-y-3 pt-2">
                  <label className="text-sm font-bold text-slate-700 ml-1 uppercase tracking-wider">I am registering as...</label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRole('innovator');
                        if (tier === 'T1') setTier('T2');
                      }}
                      className={cn(
                        "py-3 px-2 rounded-2xl font-bold text-xs transition-all border-2 flex flex-col items-center justify-center text-center gap-1",
                        role === 'innovator' ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-200" : "bg-slate-50 border-slate-100 text-slate-600 hover:border-indigo-200"
                      )}
                    >
                      <User className="w-4 h-4" />
                      <span>Innovator</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRole('teacher');
                        setTier('T1');
                      }}
                      className={cn(
                        "py-3 px-2 rounded-2xl font-bold text-xs transition-all border-2 flex flex-col items-center justify-center text-center gap-1",
                        role === 'teacher' ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-200" : "bg-slate-50 border-slate-100 text-slate-600 hover:border-indigo-200"
                      )}
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>Teacher</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('mentor')}
                      className={cn(
                        "py-3 px-2 rounded-2xl font-bold text-xs transition-all border-2 flex flex-col items-center justify-center text-center gap-1",
                        role === 'mentor' ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-200" : "bg-slate-50 border-slate-100 text-slate-600 hover:border-indigo-200"
                      )}
                    >
                      <Users className="w-4 h-4" />
                      <span>Mentor</span>
                    </button>
                  </div>
                </div>
              )}

              {!isLogin && role === 'teacher' && (
                <div className="bg-indigo-50/80 border border-indigo-100 rounded-2xl p-3 flex items-start gap-2.5 text-indigo-950">
                  <School className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <p className="text-xs leading-relaxed">
                    <strong>Educator Panel Access:</strong> You will have immediate access to the <strong>AI for Educators Bootcamp 2026</strong>, lesson plan automation generators, rubric creators, curriculum tools, and your official certified certificate portal.
                  </p>
                </div>
              )}

              {!isLogin && role !== 'mentor' && role !== 'admin' && role !== 'teacher' && (
                <div className="space-y-3 pt-2">
                  <label className="text-sm font-bold text-slate-700 ml-1 uppercase tracking-wider">Choose Tier</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['T2', 'T3', 'T4', 'T5', 'T6'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTier(t)}
                        className={cn(
                          "py-2 rounded-xl font-bold text-[10px] uppercase tracking-widest transition-all border-2",
                          tier === t ? "bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-100" : "bg-slate-50 border-slate-100 text-slate-500 hover:border-indigo-200"
                        )}
                      >
                        {t} {t === 'T2' && ' — Explorers'}{t === 'T3' && ' — Juniors'}{t === 'T4' && ' — Lower Seniors'}{t === 'T5' && ' — Upper Seniors'}{t === 'T6' && ' — Tertiary'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!isLogin && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
                  <label className="flex items-start gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      required
                      checked={publicConsent}
                      onChange={e => setPublicConsent(e.target.checked)}
                      className="mt-1 w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer"
                    />
                    <div className="text-xs text-slate-700 leading-snug">
                      <span className="font-bold text-slate-900 block">
                        Public Chapter & Directory Visibility Consent *
                      </span>
                      <span>
                        I consent and agree that my full name / username, school/institution, and chapter membership will be publicly visible to the community and chapter rosters.
                      </span>
                    </div>
                  </label>
                </div>
              )}

              {error && (
                <motion.p
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-red-500 text-sm font-bold bg-red-50 p-4 rounded-2xl border border-red-100"
                >
                  {error}
                </motion.p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-xl shadow-indigo-200 hover:bg-indigo-700 hover:-translate-y-0.5 transition-all flex items-center justify-center space-x-2 disabled:opacity-70 disabled:hover:translate-y-0"
              >
                {loading ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <>
                    <span>{isLogin ? 'Log In' : 'Create Account'}</span>
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </motion.form>
          </AnimatePresence>

          <div className="mt-8 relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100"></div>
            </div>
            <div className="relative flex justify-center text-sm uppercase tracking-widest font-bold">
              <span className="bg-white px-4 text-slate-400">Or continue with</span>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4">
            <button
              onClick={handleGoogleSignIn}
              className="flex items-center justify-center space-x-3 bg-white border-2 border-slate-100 py-4 rounded-2xl hover:bg-slate-50 hover:border-indigo-100 transition-all font-bold text-slate-700"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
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
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>Google</span>
            </button>

            {/* Instant Gateway Access for Webpage vs LMS */}
            <div className="mt-4 pt-5 border-t border-slate-100">
              <div className="text-center mb-3">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Instant Platform Access
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">Choose your destination to explore immediately</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    loginAsGuest?.('innovator');
                    localStorage.setItem('yara_portal_mode', 'webpage');
                    navigate('/');
                  }}
                  className="p-3.5 rounded-2xl bg-blue-50/80 hover:bg-blue-100 border border-blue-200/80 text-blue-900 flex flex-col items-center justify-center text-center transition-all group shadow-2xs hover:shadow-md cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center text-blue-600 mb-1.5 group-hover:scale-110 transition-transform">
                    <Globe className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold">YARA Webpage</span>
                  <span className="text-[10px] text-blue-600/80 font-medium">Public Initiatives</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    loginAsGuest?.('innovator');
                    localStorage.setItem('yara_portal_mode', 'lms');
                    navigate('/learning');
                  }}
                  className="p-3.5 rounded-2xl bg-emerald-50/80 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-900 flex flex-col items-center justify-center text-center transition-all group shadow-2xs hover:shadow-md cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-600/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 mb-1.5 group-hover:scale-110 transition-transform">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold">YARA LMS</span>
                  <span className="text-[10px] text-emerald-600/80 font-medium">Interactive Courses</span>
                </button>
              </div>
            </div>

            <button
              onClick={handleResetSession}
              className="text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors mt-2"
            >
              Having trouble? Reset local session data
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showSuccessModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="bg-white w-full max-w-md rounded-[2.5rem] p-10 text-center shadow-2xl"
            >
              <div className="w-20 h-20 rounded-full mx-auto mb-5 p-1 bg-gradient-to-tr from-indigo-500 to-amber-400 shadow-lg flex items-center justify-center">
                <img
                  src="/assets/yara-circular-logo.png"
                  alt="YARA Logo"
                  className="w-full h-full rounded-full object-contain bg-slate-950"
                />
              </div>
              <h3 className="text-2xl sm:text-3xl font-black text-slate-900 mb-1">Welcome to YARA!</h3>
              <p className="text-slate-500 text-xs sm:text-sm font-medium mb-5">
                Official Membership Induction &amp; Platform Access
              </p>

              {/* Official Credentials Badge */}
              <div className="bg-slate-50 border-2 border-indigo-100 rounded-3xl p-5 mb-5 text-left space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-500 uppercase tracking-wider">Official Member ID:</span>
                  <span className="font-mono font-black text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200 text-sm">
                    {registeredMemberId || memberId || 'YARA-MEMBER'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs border-t border-slate-200/60 pt-2">
                  <span className="font-bold text-slate-500 uppercase tracking-wider">Inducted Position:</span>
                  <span className="font-bold text-slate-900">
                    {registeredPosition || (role === 'mentor' || role === 'admin' ? role : tier)}
                  </span>
                </div>
              </div>

              {/* Special Thanks Message */}
              <div className="bg-gradient-to-r from-indigo-50/80 to-purple-50/80 border border-indigo-200/70 rounded-2xl p-4 mb-5 text-left space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 flex items-center space-x-1">
                  <HeartHandshake className="w-3.5 h-3.5" />
                  <span>Special Thanks from YARA Directorate</span>
                </span>
                <p className="text-xs text-indigo-950 font-medium leading-relaxed italic">
                  "Thank you, <strong>{displayName.trim()}</strong>, for joining the Young Africans Robotics Association! Your active passion for robotics, technology, and AI represents the future of technological self-reliance across Zimbabwe and the African continent."
                </p>
              </div>

              {/* Welcome Email Confirmation Box */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 mb-5 text-left flex items-start space-x-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Welcome Email Dispatched:</strong> An official welcome email including your <strong>Position</strong>, <strong>Member ID</strong>, and official YARA seal has been sent to <strong>{email}</strong>.
                </span>
              </div>

              {!signupHasSession && (
                <div className="bg-blue-50 border-2 border-blue-100 rounded-3xl p-4 mb-5">
                  <div className="flex items-center justify-center space-x-2 text-blue-700 font-bold mb-1 text-xs">
                    <Mail className="w-4 h-4" />
                    <span>Email Verification Required</span>
                  </div>
                  <p className="text-blue-600 text-xs font-medium">
                    Please check your inbox at <strong>{email}</strong> to activate your account before signing in.
                  </p>
                </div>
              )}

              <div className="bg-amber-50 border-2 border-amber-100 rounded-3xl p-6 mb-8">
                <div className="flex items-center justify-center space-x-2 text-amber-700 font-bold mb-2">
                  <DollarSign className="w-5 h-5" />
                  <span>Platform Access &amp; Training</span>
                </div>
                <p className="text-amber-600 text-sm font-medium mb-4">
                  {courseFee.amount > 0
                    ? (courseFee.message.includes(courseFee.amount.toString()) ? courseFee.message : `${courseFee.message} (Amount: ${courseFee.currency}$${courseFee.amount})`)
                    : courseFee.message}
                </p>
                <div className="flex items-center justify-center space-x-2 text-amber-700 font-bold mb-2">
                  <Lightbulb className="w-5 h-5" />
                  <span>Free Trial Active</span>
                </div>
                <p className="text-amber-600 text-sm font-medium">
                  You have <span className="font-black">4 days</span> of free access to all features.
                  After this period, you will need to subscribe to continue your journey.
                </p>
              </div>

              {signupHasSession ? (
                <button
                  onClick={() => {
                    setShowSuccessModal(false);
                    if (safeRedirect) {
                      navigate(safeRedirect);
                    } else if (role === 'teacher') {
                      navigate('/educator-portal');
                    } else if (role === 'admin') {
                      navigate('/admin');
                    } else {
                      navigate('/learn');
                    }
                  }}
                  className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-xl shadow-indigo-200 hover:bg-indigo-700 transition-all"
                >
                  Start Exploring
                </button>
              ) : (
                <button
                  onClick={() => {
                    setShowSuccessModal(false);
                    setIsLogin(true);
                  }}
                  className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-xl shadow-indigo-200 hover:bg-indigo-700 transition-all"
                >
                  Go to Sign In
                </button>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ForgotPasswordModal
        isOpen={showForgotPassword}
        onClose={() => setShowForgotPassword(false)}
        defaultEmail={email || memberId}
      />
    </div>
  );
}
