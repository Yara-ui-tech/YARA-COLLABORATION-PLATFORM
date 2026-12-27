import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthContext';
import { safeSignOut } from './lib/supabase';
import { Lock } from 'lucide-react';
import Layout from './components/Layout';
import Home from './pages/Home';
import Profile from './pages/Profile';
import Ideas from './pages/Ideas';
import Projects from './pages/Projects';
import Mentorship from './pages/Mentorship';
import Events from './pages/Events';
import Resources from './pages/Resources';
import { useSearchParams } from 'react-router-dom';
import Auth from './pages/Auth';
import Feedback from './pages/Feedback';
import Admin from './pages/Admin';
import Dashboard from './pages/Dashboard';
import LiveRoom from './pages/LiveRoom';
import About from './pages/About';
import Programs from './pages/Programs';
import Impact from './pages/Impact';
import ImpactGalleryPage from './pages/ImpactGallery';
import Partners from './pages/Partners';
import Contact from './pages/Contact';
import DonationsAndSponsorships from './pages/DonationsAndSponsorships';
import VolunteerPortal from './pages/VolunteerPortal';
import ParticipantPortal from './pages/competition/ParticipantPortal';
import SponsorPortal from './pages/competition/SponsorPortal';
import JudgePortal from './pages/competition/JudgePortal';
import LiveResultsScreen from './pages/competition/LiveResultsScreen';
import CertificateVerification from './pages/competition/CertificateVerification';
import ImpactAndFinancials from './pages/competition/ImpactAndFinancials';
import SubscriptionLockoutView from './components/auth/SubscriptionLockoutView';
import YaraLearning from './pages/YaraLearning';
import MentorDashboard from './pages/MentorDashboard';
import VerifyCertificate from './pages/VerifyCertificate';
import Posts from './pages/Posts';
import Chapters from './pages/Chapters';
import Competitions from './pages/Competitions';
import AiForEducatorsBootcamp from './pages/events/AiForEducatorsBootcamp';
import EducatorPortal from './pages/EducatorPortal';
import YaraLiveHub from './pages/YaraLiveHub';
import YaraKids from './pages/YaraKids';
import ExpoShowcase from './pages/ExpoShowcase';
import EconetEnovateExpo from './pages/EconetEnovateExpo';
import SchoolDigitalHubPortal from './pages/SchoolDigitalHubPortal';
import RegionalCoordinatorPortal from './pages/RegionalCoordinatorPortal';
import DigitalInclusionFundPage from './pages/DigitalInclusionFundPage';
import OrganisationPortal from './pages/OrganisationPortal';
import TalentPassportPage from './pages/TalentPassportPage';
import Admissions from './pages/Admissions';
import StudentSelfServicePortal from './pages/StudentSelfServicePortal';
import AlumniPortal from './pages/AlumniPortal';
import { PortalProvider } from './context/PortalContext';
import FriendlyPlatformGuide from './components/FriendlyPlatformGuide';

import PublicLayout from './components/public/PublicLayout';
import Training from './pages/Training';
import SchoolManagement from './pages/SchoolManagement';
import Shop from './pages/Shop';

// YARA Safeguarding & Wellbeing Portal
import SafeguardingHub from './pages/safeguarding/SafeguardingHub';
import ChildProtectionPage from './pages/safeguarding/ChildProtectionPage';
import GbvPreventionPage from './pages/safeguarding/GbvPreventionPage';
import ReportConcernPage from './pages/safeguarding/ReportConcernPage';
import ReportTrackingPage from './pages/safeguarding/ReportTrackingPage';
import EmergencyHotlinesPage from './pages/safeguarding/EmergencyHotlinesPage';
import MentalHealthWellbeingPage from './pages/safeguarding/MentalHealthWellbeingPage';
import EducationResourcesPage from './pages/safeguarding/EducationResourcesPage';
import AwarenessCampaignsPage from './pages/safeguarding/AwarenessCampaignsPage';
import PartnersCollaborationsPage from './pages/safeguarding/PartnersCollaborationsPage';
import ChapterSafeguardingPage from './pages/safeguarding/ChapterSafeguardingPage';
import SafeguardingAdminDashboard from './pages/safeguarding/SafeguardingAdminDashboard';

const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, loading, isAuthReady, isHalted, isSubscriptionExpired, isTrialExpired } = useAuth();

  if (!isAuthReady || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" />;
  }

  if (isHalted) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 p-8 text-center">
        <div className="w-20 h-20 bg-red-50 rounded-3xl flex items-center justify-center text-red-600 mb-6">
          <Lock className="w-10 h-10" />
        </div>
        <h2 className="text-3xl font-bold text-slate-900 mb-4">Account Halted</h2>
        <p className="text-slate-500 max-w-md mb-8">
          Your account has been halted by an administrator. Please contact support or your administrator to resolve this.
        </p>
        <button 
          onClick={() => safeSignOut()}
          className="bg-indigo-600 text-white px-8 py-3 rounded-2xl font-bold hover:bg-indigo-700 transition-all"
        >
          Sign Out
        </button>
      </div>
    );
  }

  // Note: When trial or subscription expires, the user retains access to the webpage, updates,
  // and community, while individual courses and premium events will be locked inside their respective views.
  return <>{children}</>;
};

const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  const normalizedRole = String(profile?.role || user?.user_metadata?.role || '').toLowerCase().trim();
  const isAdminOrRegional =
    normalizedRole === 'admin' ||
    ['regional_coordinator', 'provincial_coordinator', 'district_coordinator', 'school_patron', 'coordinator'].includes(normalizedRole) ||
    user?.email === 'manongwasimbarashe394@gmail.com' || 
    user?.email === 'goyaracorp@gmail.com' ||
    profile?.email === 'manongwasimbarashe394@gmail.com' ||
    profile?.email === 'goyaracorp@gmail.com';

  if (!user || !isAdminOrRegional) {
    return <Navigate to="/learn" replace />;
  }

  return <>{children}</>;
};

const MentorRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  const isMentor = profile?.role === 'mentor' || 
    profile?.role === 'admin' || 
    user?.email === 'manongwasimbarashe394@gmail.com' || 
    user?.email === 'goyaracorp@gmail.com' ||
    profile?.email === 'manongwasimbarashe394@gmail.com' ||
    profile?.email === 'goyaracorp@gmail.com';

  if (!user || !isMentor) {
    return <Navigate to="/learn" replace />;
  }

  return <>{children}</>;
};

// Smart redirector unifying legacy /curriculum links into the unified YARA Robotics Academy
const CurriculumRedirect: React.FC = () => {
  const [searchParams] = useSearchParams();
  const cert = searchParams.get('cert');
  const session = searchParams.get('session');

  if (cert) {
    return <Navigate to={`/verify-certificate?cert=${encodeURIComponent(cert)}`} replace />;
  }
  if (session) {
    return <Navigate to={`/learning?session=${encodeURIComponent(session)}`} replace />;
  }
  return <Navigate to="/learning?tab=courses" replace />;
};

const AppContent = () => {
  return (
    <Router>
      <PortalProvider>
        <Routes>
          {/* ========================================================= */}
          {/* PUBLIC YARA WEBSITE (Freely accessible without login)      */}
          {/* ========================================================= */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/programs" element={<Programs />} />
            <Route path="/training" element={<Training />} />
            <Route path="/schools" element={<SchoolManagement />} />
            <Route path="/school-management" element={<SchoolManagement />} />
            <Route path="/clubs" element={<SchoolManagement />} />

            {/* Competitions Ecosystem */}
            <Route path="/competitions" element={<Competitions />} />
            <Route path="/all-competitions" element={<Competitions />} />
            <Route path="/competitions/yara-2026" element={<Competitions />} />
            <Route path="/yara-competition-2026" element={<Competitions />} />
            <Route path="/competition" element={<Competitions />} />
            <Route path="/competition/participant" element={<ParticipantPortal />} />
            <Route path="/competition/sponsors" element={<SponsorPortal />} />
            <Route path="/sponsors" element={<SponsorPortal />} />
            <Route path="/competition/volunteers" element={<VolunteerPortal />} />
            <Route path="/volunteer" element={<VolunteerPortal />} />
            <Route path="/volunteers" element={<VolunteerPortal />} />
            <Route path="/competition/judges" element={<JudgePortal />} />
            <Route path="/judges" element={<JudgePortal />} />
            <Route path="/competition/live-results" element={<LiveResultsScreen />} />
            <Route path="/live-results" element={<LiveResultsScreen />} />
            <Route path="/competition/impact" element={<ImpactAndFinancials />} />

            {/* Public Events & Bootcamps */}
            <Route path="/events" element={<Events />} />
            <Route path="/events/econet-enovate-expo" element={<EconetEnovateExpo />} />
            <Route path="/events/econet-expo" element={<EconetEnovateExpo />} />
            <Route path="/econet-expo" element={<EconetEnovateExpo />} />
            <Route path="/enovate-expo" element={<EconetEnovateExpo />} />
            <Route path="/econet-enovate" element={<EconetEnovateExpo />} />
            <Route path="/events/ai-for-educators" element={<AiForEducatorsBootcamp />} />
            <Route path="/events/ai-for-educators-bootcamp" element={<AiForEducatorsBootcamp />} />
            <Route path="/ai-for-educators" element={<AiForEducatorsBootcamp />} />
            <Route path="/bootcamp" element={<AiForEducatorsBootcamp />} />

            {/* Impact & Projects & Community */}
            <Route path="/digital-hub" element={<SchoolDigitalHubPortal />} />
            <Route path="/school-hub" element={<SchoolDigitalHubPortal />} />
            <Route path="/regional-portal" element={<RegionalCoordinatorPortal />} />
            <Route path="/regional" element={<RegionalCoordinatorPortal />} />
            <Route path="/inclusion-fund" element={<DigitalInclusionFundPage />} />
            <Route path="/digital-inclusion" element={<DigitalInclusionFundPage />} />
            <Route path="/organisations" element={<OrganisationPortal />} />
            <Route path="/organizations" element={<OrganisationPortal />} />
            <Route path="/talent-passport" element={<TalentPassportPage />} />
            <Route path="/caimex" element={<TalentPassportPage />} />
            <Route path="/admissions" element={<Admissions />} />
            <Route path="/apply" element={<Admissions />} />
            <Route path="/portal" element={<StudentSelfServicePortal />} />
            <Route path="/self-service" element={<StudentSelfServicePortal />} />
            <Route path="/student-portal" element={<StudentSelfServicePortal />} />
            <Route path="/alumni" element={<AlumniPortal />} />
            <Route path="/ecosystem-demo" element={<Navigate to="/admin" replace />} />
            <Route path="/yaria-demo" element={<Navigate to="/admin" replace />} />
            <Route path="/impact" element={<Impact />} />
            <Route path="/impact-gallery" element={<ImpactGalleryPage />} />
            <Route path="/impact-galleries" element={<ImpactGalleryPage />} />
            <Route path="/gallery" element={<ImpactGalleryPage />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/partners" element={<Partners />} />
            <Route path="/donate" element={<DonationsAndSponsorships />} />
            <Route path="/sponsorship" element={<DonationsAndSponsorships />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/posts" element={<Posts />} />
            <Route path="/news" element={<Posts />} />
            <Route path="/announcements" element={<Posts />} />
            <Route path="/chapters" element={<Chapters />} />
            <Route path="/yara-chapters" element={<Chapters />} />
            <Route path="/kids" element={<YaraKids />} />
            <Route path="/yara-kids" element={<YaraKids />} />
            <Route path="/infants" element={<YaraKids />} />
            <Route path="/verify" element={<VerifyCertificate />} />
            <Route path="/verify/:number" element={<VerifyCertificate />} />
            <Route path="/verify-certificate" element={<VerifyCertificate />} />
            <Route path="/verify-certificate/:number" element={<VerifyCertificate />} />
            <Route path="/library" element={<Navigate to="/learn?tab=resources" replace />} />
            <Route path="/resources" element={<Navigate to="/learn?tab=resources" replace />} />
            <Route path="/robotics-training" element={<Navigate to="/learn?tab=robotics-training" replace />} />
            <Route path="/robotics" element={<Navigate to="/learn?tab=robotics-training" replace />} />
            <Route path="/training" element={<Navigate to="/learn?tab=robotics-training" replace />} />
            <Route path="/bootcamp" element={<Navigate to="/learn?tab=robotics-training&sub=programmes" replace />} />
            <Route path="/bootcamps" element={<Navigate to="/learn?tab=robotics-training&sub=programmes" replace />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/kits" element={<Shop />} />
            <Route path="/hardware" element={<Shop />} />
            <Route path="/store" element={<Shop />} />
            <Route path="/feedback" element={<Feedback />} />
            <Route path="/reviews" element={<Feedback />} />
            <Route path="/mentorship" element={<Mentorship />} />
            <Route path="/me" element={<Navigate to="/profile" replace />} />

            {/* ========================================================= */}
            {/* YARA SAFEGUARDING, CHILD PROTECTION & WELLBEING PORTAL   */}
            {/* ========================================================= */}
            <Route path="/safeguarding" element={<SafeguardingHub />} />
            <Route path="/safeguarding/child-protection" element={<ChildProtectionPage />} />
            <Route path="/safeguarding/gbv" element={<GbvPreventionPage />} />
            <Route path="/safeguarding/report" element={<ReportConcernPage />} />
            <Route path="/safeguarding/track" element={<ReportTrackingPage />} />
            <Route path="/safeguarding/emergency" element={<EmergencyHotlinesPage />} />
            <Route path="/safeguarding/wellbeing" element={<MentalHealthWellbeingPage />} />
            <Route path="/safeguarding/mental-health" element={<MentalHealthWellbeingPage />} />
            <Route path="/safeguarding/resources" element={<EducationResourcesPage />} />
            <Route path="/safeguarding/policies" element={<EducationResourcesPage />} />
            <Route path="/safeguarding/campaigns" element={<AwarenessCampaignsPage />} />
            <Route path="/safeguarding/partners" element={<PartnersCollaborationsPage />} />
            <Route path="/safeguarding/chapters" element={<ChapterSafeguardingPage />} />
            <Route path="/safeguarding/admin" element={<SafeguardingAdminDashboard />} />
            <Route path="/child-protection" element={<ChildProtectionPage />} />
            <Route path="/gbv" element={<GbvPreventionPage />} />
            <Route path="/report-concern" element={<ReportConcernPage />} />
          </Route>

          {/* ========================================================= */}
          {/* ECONET E-NOVATION EXPO LIVE PRESENTATION & KIOSK MODE     */}
          {/* ========================================================= */}
          <Route path="/expo" element={<ExpoShowcase />} />
          <Route path="/exhibition" element={<ExpoShowcase />} />
          <Route path="/showcase" element={<ExpoShowcase />} />
          <Route path="/pitch" element={<ExpoShowcase />} />

          {/* ========================================================= */}
          {/* AUTHENTICATION & ACCESS ENTRY POINTS                      */}
          {/* ========================================================= */}
          <Route path="/auth" element={<Auth />} />
          <Route path="/login" element={<Auth />} />
          <Route path="/register" element={<Auth />} />
          <Route path="/join" element={<Auth />} />

          {/* ========================================================= */}
          {/* YARA LMS & MEMBER DASHBOARDS (Secured behind PrivateRoute) */}
          {/* ========================================================= */}
          <Route
            element={
              <PrivateRoute>
                <Layout />
              </PrivateRoute>
            }
          >
            {/* Student & Role Dashboard - Unified into Academy to avoid fragmented redirects */}
            <Route path="/dashboard" element={<Navigate to="/learn" replace />} />

            {/* Unified Learning Academy & Modules */}
            <Route path="/learn" element={<YaraLearning />} />
            <Route path="/learning" element={<YaraLearning />} />
            <Route path="/learning/*" element={<YaraLearning />} />
            <Route path="/lms" element={<Navigate to="/learn" replace />} />
            <Route path="/academy" element={<Navigate to="/learn" replace />} />
            <Route path="/curriculum" element={<CurriculumRedirect />} />
            <Route path="/curriculum/*" element={<CurriculumRedirect />} />
            <Route path="/tracks" element={<CurriculumRedirect />} />
            <Route path="/curriculum-tracks" element={<CurriculumRedirect />} />
            <Route path="/robotics-curriculum" element={<CurriculumRedirect />} />
            <Route path="/courses" element={<CurriculumRedirect />} />

            {/* Innovation & Mentorship */}
            <Route path="/ideas" element={<Ideas />} />
            <Route path="/mentorship" element={<Mentorship />} />
            <Route path="/mentor-dashboard" element={<MentorRoute><MentorDashboard /></MentorRoute>} />
            <Route path="/resources" element={<Navigate to="/learn?tab=resources" replace />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/kits" element={<Shop />} />
            <Route path="/hardware" element={<Shop />} />
            <Route path="/store" element={<Shop />} />
            <Route path="/feedback" element={<Feedback />} />
            <Route path="/profile" element={<Profile />} />

            {/* Teacher / Patron Hub & Competition Prep Suite */}
            <Route path="/educator-portal" element={<EducatorPortal />} />
            <Route path="/educators" element={<EducatorPortal />} />
            <Route path="/educator" element={<EducatorPortal />} />
            <Route path="/teacher" element={<EducatorPortal />} />
            <Route path="/teachers" element={<EducatorPortal />} />
            <Route path="/educators-portal" element={<EducatorPortal />} />

            {/* Live Interactive Hub */}
            <Route path="/live" element={<YaraLiveHub />} />
            <Route path="/live-sessions" element={<YaraLiveHub />} />
            <Route path="/live/:roomId" element={<LiveRoom />} />

            {/* Admin Console */}
            <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
          </Route>

          {/* Catch-all redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </PortalProvider>
    </Router>
  );
};

import ErrorBoundary from './components/ErrorBoundary';
import ConfirmDialogHost from './components/ConfirmDialogHost';

import { RuralAccessibilityProvider } from './context/RuralAccessibilityContext';
import { AccessibilityProvider } from './context/AccessibilityContext';
import AccessibilityWidget from './components/accessibility/AccessibilityWidget';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RuralAccessibilityProvider>
          <AccessibilityProvider>
            {/* Screen Reader & Keyboard Skip Link */}
            <a href="#main-content" className="skip-link">
              Skip to main content
            </a>
            <AppContent />
            <ConfirmDialogHost />
          </AccessibilityProvider>
        </RuralAccessibilityProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

