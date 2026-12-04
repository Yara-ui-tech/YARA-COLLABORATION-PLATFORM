import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Monitor,
  Wifi,
  WifiOff,
  Lock,
  LogOut,
  RefreshCw,
  CheckCircle2,
  KeyRound,
  QrCode,
  ShieldCheck,
  Users,
  Wrench,
  Calendar,
  BookOpen,
  Send,
  Plus,
  BatteryCharging,
  Server,
  Clock,
  AlertCircle
} from 'lucide-react';
import {
  HubDeviceAsset,
  HubLabSession,
  HubStudentEnrolment,
  RegionalTaskItem,
  RegionalTaskSubmission,
  SchoolDigitalHub
} from '../types/yariaEcosystem';
import {
  addPatronFeedbackToSubmission,
  authenticateHubStudent,
  authenticateHubStudentByQr,
  createHubLabSession,
  enrollHubStudent,
  listHubDevices,
  listHubLabSessions,
  listHubStudents,
  listRegionalTasks,
  listSchoolDigitalHubs,
  listTaskSubmissions,
  patronResetStudentPin,
  saveHubDevice,
  saveSchoolDigitalHub,
  submitStudentTaskWork,
  syncPendingOfflineSubmissions
} from '../services/yariaEcosystemService';
import {
  cacheTasksForOfflineHub,
  getCachedOfflinePacks,
  getPendingOfflineSubmissions,
  OfflineLearningPack
} from '../services/offlineSyncService';
import { ASSETS } from '../constants/assets';

const INACTIVITY_LIMIT_SECONDS = 300; // 5-minute shared-computer auto-logout

export default function SchoolDigitalHubPortal() {
  const [viewMode, setViewMode] = useState<'student_kiosk' | 'patron_console'>('student_kiosk');
  const [hubs, setHubs] = useState<SchoolDigitalHub[]>([]);
  const [selectedHubId, setSelectedHubId] = useState<string>('');
  const [devices, setDevices] = useState<HubDeviceAsset[]>([]);
  const [students, setStudents] = useState<HubStudentEnrolment[]>([]);
  const [sessions, setSessions] = useState<HubLabSession[]>([]);
  const [tasks, setTasks] = useState<RegionalTaskItem[]>([]);
  const [submissions, setSubmissions] = useState<RegionalTaskSubmission[]>([]);
  const [offlinePacks, setOfflinePacks] = useState<OfflineLearningPack[]>([]);

  // Connectivity & Offline Sync State
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const isOffline = simulatedOffline || !browserOnline;
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Shared-Computer Student Auth State
  const [loginMethod, setLoginMethod] = useState<'pin' | 'qr'>('pin');
  const [studentNumberInput, setStudentNumberInput] = useState('YARIA-STU-001');
  const [pinInput, setPinInput] = useState('2026');
  const [qrInput, setQrInput] = useState('hubqr_sample_rumbidzai_001');
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeStudent, setActiveStudent] = useState<HubStudentEnrolment | null>(null);
  const [inactivitySecondsLeft, setInactivitySecondsLeft] = useState(INACTIVITY_LIMIT_SECONDS);

  // Student Learning Task Submission State
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [projectTitle, setProjectTitle] = useState('');
  const [submissionText, setSubmissionText] = useState('');
  const [selectedQuizAnswer, setSelectedQuizAnswer] = useState<number>(0);

  // Patron Management Form States
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentGrade, setNewStudentGrade] = useState('Form 3');
  const [newStudentGender, setNewStudentGender] = useState<'girl' | 'boy'>('girl');
  const [newStudentPin, setNewStudentPin] = useState('');
  const [newStudentParentConsent, setNewStudentParentConsent] = useState(true);
  const [issuedCredentialNote, setIssuedCredentialNote] = useState<string | null>(null);

  const [newDeviceTag, setNewDeviceTag] = useState('');
  const [newDeviceType, setNewDeviceType] = useState<HubDeviceAsset['device_type']>('desktop');
  const [newDeviceModel, setNewDeviceModel] = useState('');

  const [newHubName, setNewHubName] = useState('');
  const [newHubProvince, setNewHubProvince] = useState('Mashonaland West');
  const [newHubDistrict, setNewHubDistrict] = useState('Makonde');
  const [newHubTier, setNewHubTier] = useState<10 | 15 | 20>(15);
  const [newHubPatron, setNewHubPatron] = useState('');

  const inactivityTimerRef = useRef<number | null>(null);

  const loadHubData = useCallback(async () => {
    const [hubList, taskList, subList] = await Promise.all([
      listSchoolDigitalHubs(),
      listRegionalTasks(),
      listTaskSubmissions()
    ]);
    setHubs(hubList);
    const activeHub = selectedHubId || hubList[0]?.id || '';
    if (!selectedHubId && activeHub) setSelectedHubId(activeHub);

    setTasks(taskList);
    setSubmissions(subList);
    setPendingSyncCount(getPendingOfflineSubmissions().length);

    if (taskList.length > 0) {
      const packs = cacheTasksForOfflineHub(taskList);
      setOfflinePacks(packs);
      if (!selectedTaskId) setSelectedTaskId(taskList[0].id);
    } else {
      setOfflinePacks(getCachedOfflinePacks());
    }

    if (activeHub) {
      const [devList, stuList, sessList] = await Promise.all([
        listHubDevices(activeHub),
        listHubStudents(activeHub),
        listHubLabSessions(activeHub)
      ]);
      setDevices(devList);
      setStudents(stuList);
      setSessions(sessList);
    }
  }, [selectedHubId, selectedTaskId]);

  useEffect(() => {
    loadHubData();
  }, [loadHubData]);

  // Real browser online/offline listener + automatic sync on reconnect
  useEffect(() => {
    const handleOnline = async () => {
      setBrowserOnline(true);
      if (!simulatedOffline) {
        const res = await syncPendingOfflineSubmissions();
        if (res.syncedCount > 0) {
          setSyncMessage(`Connectivity restored! Automatically synced ${res.syncedCount} offline student submission(s).`);
          loadHubData();
        }
      }
    };
    const handleOffline = () => setBrowserOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [simulatedOffline, loadHubData]);

  // Shared-Computer Inactivity Auto-Logout Enforcement
  useEffect(() => {
    if (!activeStudent) return;

    const resetCountdown = () => setInactivitySecondsLeft(INACTIVITY_LIMIT_SECONDS);
    window.addEventListener('pointerdown', resetCountdown);
    window.addEventListener('keydown', resetCountdown);

    inactivityTimerRef.current = window.setInterval(() => {
      setInactivitySecondsLeft(prev => {
        if (prev <= 1) {
          setActiveStudent(null);
          setSyncMessage('Shared computer session automatically logged out due to inactivity for student privacy.');
          return INACTIVITY_LIMIT_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.removeEventListener('pointerdown', resetCountdown);
      window.removeEventListener('keydown', resetCountdown);
      if (inactivityTimerRef.current) window.clearInterval(inactivityTimerRef.current);
    };
  }, [activeStudent]);

  const currentHub = hubs.find(h => h.id === selectedHubId) || hubs[0];

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const res =
      loginMethod === 'pin'
        ? await authenticateHubStudent(studentNumberInput, pinInput)
        : await authenticateHubStudentByQr(qrInput);

    if (!res.success || !res.student) {
      setAuthError(res.error || 'Authentication failed.');
      return;
    }
    setActiveStudent(res.student);
    setInactivitySecondsLeft(INACTIVITY_LIMIT_SECONDS);
  };

  const handleManualSync = async () => {
    if (isOffline) {
      setSyncMessage('Still offline — reconnect internet or turn off Offline Simulation to synchronize queued work.');
      return;
    }
    const res = await syncPendingOfflineSubmissions();
    setSyncMessage(
      res.syncedCount > 0
        ? `Synchronized ${res.syncedCount} queued offline submission(s) to the YARIA national registry.`
        : 'All hub records are already synchronized.'
    );
    await loadHubData();
  };

  const handleSubmitStudentWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent || !selectedTaskId || !submissionText.trim()) return;
    const pack = offlinePacks.find(p => p.taskId === selectedTaskId);
    const quizScore = pack ? (selectedQuizAnswer === pack.correctOptionIndex ? 100 : 50) : 100;

    await submitStudentTaskWork(
      {
        task_id: selectedTaskId,
        hub_id: activeStudent.hub_id,
        student_number: activeStudent.student_number,
        student_name: activeStudent.full_name,
        project_title: projectTitle.trim() || 'Shared Lab Prototype Submission',
        submission_text: submissionText.trim(),
        quiz_score: quizScore,
        submitted_offline: isOffline
      },
      isOffline
    );

    setProjectTitle('');
    setSubmissionText('');
    setSyncMessage(
      isOffline
        ? 'Saved locally on shared lab cache! Your submission is queued and will automatically sync when internet returns.'
        : 'Task and project submitted & synced live to your School Patron and Regional Dashboard!'
    );
    await loadHubData();
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentHub || !newStudentName.trim()) return;
    const res = await enrollHubStudent({
      hub_id: currentHub.id,
      full_name: newStudentName,
      grade_or_form: newStudentGrade,
      gender: newStudentGender,
      pin: newStudentPin || String(Math.floor(1000 + Math.random() * 9000)),
      parent_consent_approved: newStudentParentConsent
    });
    setNewStudentName('');
    setNewStudentPin('');
    setIssuedCredentialNote(
      `Enrolled ${res.student.full_name}! Student Number: ${res.student.student_number} | PIN: ${res.issuedPin} | QR Pass: ${res.student.qr_access_token} (Sponsored Free Access)`
    );
    await loadHubData();
  };

  const handlePatronResetPin = async (student: HubStudentEnrolment) => {
    const newPin = window.prompt(`Enter new 4-digit PIN for ${student.full_name} (${student.student_number}):`, '2026');
    if (!newPin || newPin.trim().length < 4) return;
    await patronResetStudentPin(student.id, newPin.trim());
    setIssuedCredentialNote(`Patron-assisted PIN reset complete for ${student.student_number}.`);
    await loadHubData();
  };

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentHub || !newDeviceTag.trim()) return;
    await saveHubDevice({
      hub_id: currentHub.id,
      asset_tag: newDeviceTag.trim().toUpperCase(),
      device_type: newDeviceType,
      model_name: newDeviceModel.trim() || 'Standard Hub Asset',
      status: 'operational',
      last_maintenance_at: new Date().toISOString().split('T')[0],
      maintenance_notes: 'Registered by School Patron'
    });
    setNewDeviceTag('');
    setNewDeviceModel('');
    await loadHubData();
  };

  const handleRegisterHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHubName.trim()) return;
    const created = await saveSchoolDigitalHub({
      hub_code: `HUB-${newHubProvince.slice(0, 2).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`,
      school_name: newHubName.trim(),
      province: newHubProvince,
      district: newHubDistrict.trim() || 'District HQ',
      patron_name: newHubPatron.trim() || 'Assigned School Patron',
      computer_tier: newHubTier,
      computers_deployed: newHubTier,
      has_router: true,
      has_power_backup: true,
      has_local_cache_server: true,
      connectivity_status: 'online',
      is_underserved: true,
      is_sample_data: false
    });
    setSelectedHubId(created.id);
    setNewHubName('');
    setNewHubPatron('');
    await loadHubData();
  };

  const activePack = offlinePacks.find(p => p.taskId === selectedTaskId);

  return (
    <div className="min-h-screen bg-[#040B24] text-white py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* TOP DIGITAL HUB HEADER */}
        <header className="rounded-3xl bg-gradient-to-r from-[#06143F] via-[#0B2D78] to-[#1E1B4B] border border-blue-500/30 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-2xl">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/40 text-cyan-200 text-[11px] font-black uppercase tracking-wider">
              <Monitor className="w-3.5 h-3.5" />
              <span>YARIA School Digital Hub • Shared-Computer &amp; Offline-Capable</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
              {currentHub?.school_name || 'YARIA School Digital Hub'}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/85 max-w-2xl">
              Zero smartphone, zero personal email, and zero mobile data required. Students sign in on shared {currentHub?.computer_tier || 15}-PC labs using their Student Number + PIN or School QR Pass, learn offline, and sync automatically on reconnect.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const nextOffline = !simulatedOffline;
                setSimulatedOffline(nextOffline);
                if (!nextOffline) {
                  setTimeout(() => handleManualSync(), 150);
                }
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border cursor-pointer transition ${
                isOffline
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
              }`}
            >
              {isOffline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
              <span>{isOffline ? 'Offline Mode (Local Cache Active)' : 'Online (Click to Test Offline)'}</span>
            </button>

            <button
              type="button"
              onClick={handleManualSync}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 border border-white/15 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync Queue ({pendingSyncCount})</span>
            </button>
          </div>
        </header>

        {/* VISUAL SHOWCASE: REAL RURAL DIGITAL HUB MODEL */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              img: ASSETS.YARIA_ECOSYSTEM.SOLAR_DIGITAL_HUB,
              badge: 'Solar-Powered & Offline-Capable',
              title: 'Off-Grid Rural Computer Labs',
              caption: '10, 15, or 20 workstations backed by hybrid solar power and local offline lesson caches.'
            },
            {
              img: ASSETS.YARIA_ECOSYSTEM.PATRON_MENTORING,
              badge: 'Patron-Supervised Access',
              title: 'Guided 1-on-1 School Lab Mentorship',
              caption: 'School patrons manage attendance, reset forgotten PINs, and coach learners hands-on.'
            },
            {
              img: ASSETS.YARIA_ECOSYSTEM.SHARED_PC_SECONDARY,
              badge: 'Shared-PC Security',
              title: 'Zero Smartphone or Data Needed',
              caption: 'Learners log in via Student Number + PIN or School QR pass with 5-minute auto-logout.'
            }
          ].map(card => (
            <div
              key={card.title}
              className="rounded-2xl overflow-hidden bg-slate-900/90 border border-blue-500/25 shadow-lg group"
            >
              <div className="relative h-44 overflow-hidden">
                <img
                  src={card.img}
                  alt={card.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#04183B]/85 backdrop-blur-sm border border-cyan-400/30 text-cyan-200 text-[10px] font-black uppercase tracking-wider">
                  {card.badge}
                </span>
              </div>
              <div className="p-4 space-y-1">
                <h3 className="text-sm font-black text-white">{card.title}</h3>
                <p className="text-xs text-blue-200/80 leading-relaxed">{card.caption}</p>
              </div>
            </div>
          ))}
        </section>

        {/* MODE SWITCHER & HUB SELECTOR */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-[#06143F] p-1 rounded-2xl border border-white/15">
            <button
              type="button"
              onClick={() => setViewMode('student_kiosk')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                viewMode === 'student_kiosk' ? 'bg-[#258BE8] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Shared-Computer Student Access
            </button>
            <button
              type="button"
              onClick={() => setViewMode('patron_console')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                viewMode === 'patron_console' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              School Patron &amp; Lab Console
            </button>
          </div>

          <select
            value={selectedHubId}
            onChange={e => setSelectedHubId(e.target.value)}
            className="bg-[#06143F] border border-white/15 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
          >
            {hubs.map(h => (
              <option key={h.id} value={h.id}>
                {h.school_name} ({h.computer_tier} PCs • {h.province})
              </option>
            ))}
          </select>
        </div>

        {syncMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{syncMessage}</span>
          </div>
        )}

        {/* ==================== STUDENT SHARED-COMPUTER KIOSK MODE ==================== */}
        {viewMode === 'student_kiosk' ? (
          !activeStudent ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 bg-[#06143F]/90 border border-blue-500/30 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
                <div className="space-y-1">
                  <span className="text-[11px] font-black uppercase tracking-widest text-cyan-300">
                    Shared School Computer Login
                  </span>
                  <h2 className="text-2xl font-black text-white">Student Sign-In (No Email or Phone Needed)</h2>
                  <p className="text-xs text-slate-300">
                    Enter your school-issued Student Number and 4-digit PIN, or scan your School QR Pass. Sessions auto-logout after 5 minutes of inactivity.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-slate-950/60 p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setLoginMethod('pin')}
                    className={`py-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                      loginMethod === 'pin' ? 'bg-[#258BE8] text-white' : 'text-slate-400'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Student No. + PIN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoginMethod('qr')}
                    className={`py-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                      loginMethod === 'qr' ? 'bg-[#258BE8] text-white' : 'text-slate-400'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>School QR Pass</span>
                  </button>
                </div>

                {authError && (
                  <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-xs font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <form onSubmit={handleStudentLogin} className="space-y-4 text-xs">
                  {loginMethod === 'pin' ? (
                    <>
                      <div>
                        <label className="font-bold text-slate-200 block mb-1">Student Number *</label>
                        <input
                          type="text"
                          required
                          value={studentNumberInput}
                          onChange={e => setStudentNumberInput(e.target.value)}
                          placeholder="e.g. YARIA-STU-001"
                          className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 font-mono font-bold text-white"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-200 block mb-1">4-Digit PIN *</label>
                        <input
                          type="password"
                          required
                          value={pinInput}
                          onChange={e => setPinInput(e.target.value)}
                          placeholder="••••"
                          className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 font-mono font-bold text-white tracking-widest"
                        />
                      </div>
                    </>
                  ) : (
                    <div>
                      <label className="font-bold text-slate-200 block mb-1">School-Issued QR Access Token *</label>
                      <input
                        type="text"
                        required
                        value={qrInput}
                        onChange={e => setQrInput(e.target.value)}
                        placeholder="Scan or paste hubqr_..."
                        className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-white"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#258BE8] to-[#073B91] hover:brightness-110 text-white font-black uppercase tracking-wider cursor-pointer shadow-lg"
                  >
                    Start Secure Shared-Lab Session
                  </button>
                </form>

                <div className="p-3.5 rounded-2xl bg-violet-500/10 border border-violet-400/30 text-[11px] text-violet-200">
                  <strong>Synthetic Demo Credentials (Sample Data):</strong> Student Number{' '}
                  <code className="font-mono text-white">YARIA-STU-001</code>, PIN{' '}
                  <code className="font-mono text-white">2026</code> (or QR Pass{' '}
                  <code className="font-mono text-white">hubqr_sample_rumbidzai_001</code>). Forgot PIN? Switch to the School Patron Console for Patron-assisted PIN reset.
                </div>
              </div>

              {/* Hub Infrastructure Status Card */}
              <div className="lg:col-span-6 space-y-4">
                {currentHub && (
                  <div className="bg-[#06143F]/80 border border-white/10 rounded-3xl p-6 space-y-4">
                    <h3 className="text-base font-black text-white">Hub Infrastructure &amp; Readiness</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                        <Monitor className="w-4 h-4 text-cyan-300 mb-1" />
                        <p className="text-lg font-black">{currentHub.computers_deployed} PCs</p>
                        <p className="text-[11px] text-slate-400">Tier-{currentHub.computer_tier} Lab</p>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                        <BatteryCharging className="w-4 h-4 text-emerald-400 mb-1" />
                        <p className="text-lg font-black">{currentHub.has_power_backup ? 'Solar Ready' : 'Grid Only'}</p>
                        <p className="text-[11px] text-slate-400">Power Backup</p>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                        <Server className="w-4 h-4 text-violet-300 mb-1" />
                        <p className="text-lg font-black">{offlinePacks.length} Packs</p>
                        <p className="text-[11px] text-slate-400">Cached Offline</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      <strong>Location:</strong> {currentHub.district}, {currentHub.province} • <strong>Patron:</strong> {currentHub.patron_name}
                      {currentHub.adopted_by_sponsor && (
                        <> • <strong className="text-emerald-300">Sponsored By:</strong> {currentHub.adopted_by_sponsor}</>
                      )}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* ACTIVE SHARED-COMPUTER STUDENT WORKSPACE */
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-400/40 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center font-black">
                    {activeStudent.full_name[0]}
                  </div>
                  <div>
                    <p className="font-black text-white text-sm">
                      {activeStudent.full_name}{' '}
                      <span className="font-mono text-cyan-300 text-xs">({activeStudent.student_number})</span>
                    </p>
                    <p className="text-[11px] text-emerald-200">
                      {activeStudent.grade_or_form} • Sponsored Free Digital Inclusion Access •{' '}
                      <Clock className="w-3 h-3 inline" /> Auto-logout in{' '}
                      <strong>
                        {Math.floor(inactivitySecondsLeft / 60)}:
                        {String(inactivitySecondsLeft % 60).padStart(2, '0')}
                      </strong>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveStudent(null)}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>End Shared Session</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Offline-Capable Tasks List */}
                <div className="lg:col-span-5 space-y-3">
                  <h3 className="text-sm font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" />
                    <span>Offline-Cached Tasks &amp; Regional Challenges</span>
                  </h3>
                  {tasks.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTaskId(t.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                        selectedTaskId === t.id
                          ? 'bg-[#073B91]/50 border-cyan-400'
                          : 'bg-[#06143F]/80 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black uppercase text-cyan-300">{t.pathway}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-200 font-bold">
                          Offline Ready
                        </span>
                      </div>
                      <h4 className="font-black text-white text-sm mt-1">{t.title}</h4>
                      <p className="text-xs text-slate-300 mt-1 line-clamp-2">{t.description}</p>
                    </button>
                  ))}
                </div>

                {/* Active Task Lesson, Quick Quiz & Offline-Capable Project Submission */}
                <div className="lg:col-span-7 bg-[#06143F]/90 border border-white/15 rounded-3xl p-6 space-y-5">
                  {activePack ? (
                    <form onSubmit={handleSubmitStudentWork} className="space-y-4 text-xs">
                      <div className="space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-wider text-violet-300">
                          {activePack.pathway} • Cached for Offline Learning
                        </span>
                        <h3 className="text-xl font-black text-white">{activePack.title}</h3>
                        <p className="text-slate-300 leading-relaxed">{activePack.lessonSummary}</p>
                      </div>

                      {/* Quick Offline Quiz */}
                      <div className="p-4 rounded-2xl bg-slate-950/70 border border-white/10 space-y-2.5">
                        <p className="font-bold text-cyan-200">{activePack.quizQuestion}</p>
                        {activePack.quizOptions.map((opt, idx) => (
                          <label key={opt} className="flex items-center gap-2 cursor-pointer text-slate-200">
                            <input
                              type="radio"
                              name="hubQuiz"
                              checked={selectedQuizAnswer === idx}
                              onChange={() => setSelectedQuizAnswer(idx)}
                              className="accent-cyan-400"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>

                      <div>
                        <label className="font-bold text-slate-200 block mb-1">Project / Solution Title *</label>
                        <input
                          type="text"
                          required
                          value={projectTitle}
                          onChange={e => setProjectTitle(e.target.value)}
                          placeholder="e.g. Solar Moisture Alert Prototype"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-200 block mb-1">Your Project Notes / Code / Answer *</label>
                        <textarea
                          required
                          rows={4}
                          value={submissionText}
                          onChange={e => setSubmissionText(e.target.value)}
                          placeholder="Describe your solution, wiring logic, or paste your code..."
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                        <span>
                          {isOffline
                            ? 'Save Submission Offline (Syncs Automatically Later)'
                            : 'Submit Project & Sync to National Dashboard'}
                        </span>
                      </button>
                    </form>
                  ) : (
                    <p className="text-slate-400 text-center py-8">Select a cached learning task on the left.</p>
                  )}
                </div>
              </div>
            </div>
          )
        ) : (
          /* ==================== SCHOOL PATRON & LAB MANAGEMENT CONSOLE ==================== */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
            {/* Enroll Student + PIN Recovery */}
            <div className="lg:col-span-6 bg-[#06143F]/90 border border-white/15 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-cyan-300" />
                  <span>Enrolled Hub Students ({students.length})</span>
                </h3>
              </div>

              {issuedCredentialNote && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 font-bold">
                  {issuedCredentialNote}
                </div>
              )}

              <form onSubmit={handleEnrollStudent} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-4 rounded-2xl bg-slate-950/60 border border-white/10">
                <input
                  type="text"
                  required
                  value={newStudentName}
                  onChange={e => setNewStudentName(e.target.value)}
                  placeholder="Student Full Name *"
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-semibold"
                />
                <input
                  type="text"
                  value={newStudentGrade}
                  onChange={e => setNewStudentGrade(e.target.value)}
                  placeholder="Grade / Form (e.g. Form 3)"
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                />
                <select
                  value={newStudentGender}
                  onChange={e => setNewStudentGender(e.target.value as any)}
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                >
                  <option value="girl">Girl Innovator</option>
                  <option value="boy">Boy Innovator</option>
                </select>
                <input
                  type="text"
                  value={newStudentPin}
                  onChange={e => setNewStudentPin(e.target.value)}
                  placeholder="4-digit PIN (auto if blank)"
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono"
                />
                <label className="sm:col-span-2 flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newStudentParentConsent}
                    onChange={e => setNewStudentParentConsent(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Parent/Guardian safeguarding consent &amp; progress updates approved</span>
                </label>
                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 rounded-xl bg-[#258BE8] hover:brightness-110 text-white font-black uppercase cursor-pointer"
                >
                  Enroll Student (Free Sponsored Access)
                </button>
              </form>

              <div className="space-y-2 max-h-72 overflow-y-auto">
                {students.map(stu => (
                  <div key={stu.id} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-white">{stu.full_name}</p>
                      <p className="text-[11px] text-cyan-300 font-mono">
                        {stu.student_number} • {stu.grade_or_form} • QR: {stu.qr_access_token}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePatronResetPin(stu)}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-200 border border-amber-400/30 font-bold cursor-pointer shrink-0"
                    >
                      Reset PIN
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Equipment Inventory & Maintenance + Submissions Review */}
            <div className="lg:col-span-6 space-y-6">
              <div className="bg-[#06143F]/90 border border-white/15 rounded-3xl p-6 space-y-4">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-300" />
                  <span>Lab Equipment &amp; Maintenance Tracker ({devices.length})</span>
                </h3>

                <form onSubmit={handleAddDevice} className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={newDeviceTag}
                    onChange={e => setNewDeviceTag(e.target.value)}
                    placeholder="Asset Tag"
                    className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                  <select
                    value={newDeviceType}
                    onChange={e => setNewDeviceType(e.target.value as any)}
                    className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="desktop">Desktop PC</option>
                    <option value="laptop">Laptop</option>
                    <option value="router">Internet Router</option>
                    <option value="solar_inverter">Solar Backup</option>
                    <option value="local_server">Local Cache Server</option>
                    <option value="robotics_kit">Robotics Kit</option>
                  </select>
                  <button type="submit" className="py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold cursor-pointer">
                    + Add Asset
                  </button>
                </form>

                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {devices.map(d => (
                    <div key={d.id} className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-cyan-300">{d.asset_tag}</span>{' '}
                        <span className="text-white font-semibold">{d.model_name}</span>
                        <span className="text-slate-400 block text-[10px]">{d.maintenance_notes}</span>
                      </div>
                      <select
                        value={d.status}
                        onChange={async e => {
                          await saveHubDevice({ ...d, status: e.target.value as any });
                          await loadHubData();
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-bold text-emerald-300"
                      >
                        <option value="operational">Operational</option>
                        <option value="maintenance">Maintenance</option>
                        <option value="faulty">Faulty</option>
                        <option value="retired">Retired</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Register New School Digital Hub (10 / 15 / 20 Computers) */}
              <div className="bg-[#06143F]/90 border border-white/15 rounded-3xl p-6 space-y-3">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>Register New Underserved School Digital Hub</span>
                </h3>
                <form onSubmit={handleRegisterHub} className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={newHubName}
                    onChange={e => setNewHubName(e.target.value)}
                    placeholder="School Name *"
                    className="col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                  <input
                    type="text"
                    value={newHubProvince}
                    onChange={e => setNewHubProvince(e.target.value)}
                    placeholder="Province"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                  <input
                    type="text"
                    value={newHubDistrict}
                    onChange={e => setNewHubDistrict(e.target.value)}
                    placeholder="District"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                  <select
                    value={newHubTier}
                    onChange={e => setNewHubTier(Number(e.target.value) as 10 | 15 | 20)}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
                  >
                    <option value={10}>10-Computer Lab</option>
                    <option value={15}>15-Computer Lab</option>
                    <option value={20}>20-Computer Lab</option>
                  </select>
                  <input
                    type="text"
                    value={newHubPatron}
                    onChange={e => setNewHubPatron(e.target.value)}
                    placeholder="School Patron Name"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                  <button type="submit" className="col-span-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase cursor-pointer">
                    Create School Digital Hub
                  </button>
                </form>
              </div>
            </div>

            {/* Patron Review of Student Submissions */}
            <div className="lg:col-span-12 bg-[#06143F]/90 border border-white/15 rounded-3xl p-6 space-y-3">
              <h3 className="text-base font-black text-white">Student Submissions &amp; Patron Feedback ({submissions.length})</h3>
              {submissions.length === 0 ? (
                <p className="text-slate-400">No student submissions yet. Sign in as a student in Shared-Computer mode to submit work.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {submissions.map(sub => (
                    <div key={sub.id} className="p-4 rounded-2xl bg-slate-950/70 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">{sub.project_title || 'Student Submission'}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            sub.synced ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {sub.synced ? 'Synced' : 'Pending Offline Sync'}
                        </span>
                      </div>
                      <p className="text-[11px] text-cyan-300">
                        {sub.student_name} ({sub.student_number}) • Quiz: {sub.quiz_score ?? '—'}%
                      </p>
                      <p className="text-slate-300">{sub.submission_text}</p>
                      {sub.patron_feedback ? (
                        <p className="text-emerald-300 text-[11px] font-semibold">
                          Patron Feedback: {sub.patron_feedback}
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            const fb = window.prompt('Enter Patron feedback for this student submission:', 'Well done! Ready for regional showcase.');
                            if (!fb) return;
                            await addPatronFeedbackToSubmission(sub.id, fb, 'approved');
                            await loadHubData();
                          }}
                          className="px-3 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-bold cursor-pointer"
                        >
                          Approve &amp; Add Feedback
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
