import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useParams, Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  CheckCircle2, 
  XCircle, 
  Search, 
  Award, 
  Calendar, 
  User, 
  BookOpen, 
  ArrowLeft,
  Printer,
  Lock,
  Download,
  Linkedin,
  Copy,
  Check,
  ExternalLink,
  FileCheck2
} from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { 
  lookupAnyVerifiableCertificate, 
  VerifiableGreatLearningCertificate,
  getLinkedInAddCertificationUrl
} from '../services/greatLearningCertService';
import { YaraAccreditedCertificateCanvas } from '../components/lms/YaraAccreditedCertificateCanvas';
import { getPublicCertificate } from '../services/yaraLmsService';
import { getEducatorCertificateByCodeOrEmail } from '../services/eventRegistrationService';
import { yaraV3Service } from '../services/v3/yaraV3Service';
import { EducatorCertificateData } from '../types/eventRegistration';
import EducatorCertificate from '../components/events/EducatorCertificate';
import { ASSETS } from '../constants/assets';
import {
  verifyCertificateInRegistry,
  RegistryVerificationResult,
  logVerificationAttempt
} from '../services/yaraCertificateStudioService';
import {
  YaraVectorCertificateRenderer,
  downloadCertificateSvgAsPdf
} from '../components/certificates/YaraVectorCertificateRenderer';
import { YaraMasterCertificateCanvas } from '../components/certificates/YaraMasterCertificateCanvas';
import {
  formatDisplayDate,
  verifyMemberIdToken
} from '../services/idCardManagementService';
import { MemberIdVerificationResult } from '../types/idCardDesigner';

export default function VerifyCertificate() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { number: certParam } = useParams<{ number?: string }>();
  const certIdFromQuery = certParam || searchParams.get('id') || searchParams.get('cert') || '';

  const [inputCode, setInputCode] = useState(certIdFromQuery);
  const [certificate, setCertificate] = useState<VerifiableGreatLearningCertificate | null>(null);
  const [legacyCertificate, setLegacyCertificate] = useState<any | null>(null);
  const [educatorCertificate, setEducatorCertificate] = useState<EducatorCertificateData | null>(null);
  const [studioVerification, setStudioVerification] = useState<RegistryVerificationResult | null>(null);
  const [memberIdVerification, setMemberIdVerification] = useState<MemberIdVerificationResult | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const certCardRef = useRef<HTMLDivElement>(null);
  const studioSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (certIdFromQuery) {
      handleVerify(certIdFromQuery);
    }
  }, [certIdFromQuery]);

  const handleVerify = async (codeToVerify: string) => {
    const code = codeToVerify.trim();
    if (!code) return;

    setLoading(true);
    setSearched(true);
    setCertificate(null);
    setLegacyCertificate(null);
    setEducatorCertificate(null);
    setStudioVerification(null);
    setMemberIdVerification(null);

    try {
      // 00. Check Official YARA Membership ID Card Registry (secure verification token or Member ID)
      const memberRes = await verifyMemberIdToken(code);
      if (memberRes.found) {
        setMemberIdVerification(memberRes);
        setLoading(false);
        return;
      }

      // 0A. Check Authoritative YARA Certificate Studio Database Registry (www.yaria.tech/verify)
      const studioRes = await verifyCertificateInRegistry(code);
      if (studioRes.found) {
        setStudioVerification(studioRes);
        setLoading(false);
        return;
      }

      // 0. Check Master v3.3 verify_certificate RPC
      const v3Cert = await yaraV3Service.verifyCertificate(code);
      if (v3Cert) {
        setLegacyCertificate({
          certificate_number: v3Cert.certificate_number || code,
          student_name: v3Cert.recipient_name || v3Cert.profiles?.display_name || 'YARA Graduate',
          course_title: v3Cert.course_title || v3Cert.courses?.title || 'YARA Robotics & Emerging Technology',
          issue_date: v3Cert.issued_at || v3Cert.created_at || new Date().toISOString(),
          is_valid: true
        });
        setLoading(false);
        return;
      }

      // 1. Check Unified Great Learning certificate lookup
      const foundUnified = await lookupAnyVerifiableCertificate(code);
      if (foundUnified) {
        setCertificate(foundUnified);
        setLoading(false);
        return;
      }

      // 2. Check Educator Certificate
      const eduCert = await getEducatorCertificateByCodeOrEmail(code);
      if (eduCert) {
        setEducatorCertificate(eduCert);
        setLoading(false);
        return;
      }

      // 3. Check legacy LMS Graduate Certificate
      const foundLegacy = await getPublicCertificate(code);
      if (foundLegacy) {
        setLegacyCertificate(foundLegacy);
      } else {
        await logVerificationAttempt(code, 'not_found');
      }
    } catch (e) {
      console.error('Verify error:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputCode.trim()) {
      setSearchParams({ id: inputCode.trim() });
      handleVerify(inputCode.trim());
    }
  };

  const handleDownloadPdf = async () => {
    if (!certCardRef.current) return;
    setIsExportingPdf(true);
    // CRITICAL FOR INP: Yield to the paint loop so React renders loading state immediately
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
    try {
      const canvas = await html2canvas(certCardRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`${certificate?.certificateNumber || legacyCertificate?.certificate_number || 'YARA-Verified-Certificate'}.pdf`);
    } catch (err) {
      console.error('PDF export error:', err);
      setTimeout(() => window.print(), 50);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleCopyLink = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  const linkedInAddUrl = certificate ? getLinkedInAddCertificationUrl(certificate) : '';

  return (
    <div className="min-h-screen bg-slate-950 py-10 px-4 sm:px-6 text-slate-100">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Navigation back */}
        <div className="flex items-center justify-between print:hidden">
          <Link
            to="/learning"
            className="text-xs font-bold text-slate-400 hover:text-white flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to YARA Learning Academy
          </Link>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30">
            <ShieldCheck className="w-3.5 h-3.5" /> Official Accreditation Registry
          </div>
        </div>

        {/* Verification Container */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-xl space-y-6 print:border-none print:shadow-none print:p-0">
          <div className="text-center space-y-2 print:hidden">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400 shadow-sm">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              YARA Credential Verification Portal
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto">
              Verify the authenticity of official Membership ID Cards and accredited certificates issued by the Young Africans Robotics Association (YARA).
            </p>
          </div>

          {/* Search Bar */}
          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 print:hidden">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Enter Member ID, Verification Token, or Certificate Number (e.g. YARA-M00001, YARA-AI-EDU-2026-0001...)"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl transition shadow-md shadow-emerald-600/20 cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Verifying Credential…' : 'Verify Credential'}
            </button>
          </form>

          {/* Verification Results */}
          {searched && (
            <div className="pt-6 border-t border-slate-100">
              {loading ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  <div className="w-7 h-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                  Querying institutional registry and cryptographic database…
                </div>
              ) : memberIdVerification?.found && memberIdVerification.card ? (
                /* Official Public YARA Membership ID Verification Card (Privacy-Preserving) */
                <div className="space-y-6">
                  {(() => {
                    const c = memberIdVerification.card!;
                    const st = memberIdVerification.effectiveStatus;
                    const isActive = st === 'ACTIVE';
                    const isExpired = st === 'EXPIRED';
                    const isRevoked = st === 'REVOKED';
                    const isSuspended = st === 'SUSPENDED';

                    return (
                      <div className="max-w-2xl mx-auto rounded-3xl overflow-hidden border-2 border-slate-800 bg-slate-950 shadow-2xl">
                        {/* Status Banner */}
                        <div
                          className={`px-6 py-4 flex flex-wrap items-center justify-between gap-3 ${
                            isActive
                              ? 'bg-emerald-950/80 border-b border-emerald-500/40'
                              : isExpired
                              ? 'bg-amber-950/80 border-b border-amber-500/40'
                              : 'bg-red-950/80 border-b border-red-500/40'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            {isActive ? (
                              <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
                            ) : (
                              <XCircle className={`w-7 h-7 shrink-0 ${isExpired ? 'text-amber-400' : 'text-red-400'}`} />
                            )}
                            <div>
                              <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wide">
                                {isActive
                                  ? 'Verified Official YARA Member'
                                  : isExpired
                                  ? 'Membership Card Expired'
                                  : isRevoked
                                  ? 'Membership Card Revoked'
                                  : 'Membership Card Suspended'}
                              </h3>
                              <p className="text-[11px] text-slate-300">
                                {isActive
                                  ? 'Authenticated live against the Young Africans Robotics Association registry.'
                                  : isExpired
                                  ? 'This membership card has passed its validity date and requires renewal.'
                                  : c.revoked_reason || 'This card is no longer valid for official YARA identification.'}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-widest ${
                              isActive
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                : isExpired
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                : 'bg-red-500/20 text-red-300 border border-red-400/40'
                            }`}
                          >
                            {st}
                          </span>
                        </div>

                        {/* Public Member Details (Strictly No Private Contact/DB Info Exposed) */}
                        <div className="p-6 sm:p-8 space-y-6">
                          <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
                            <div className="w-11 h-11 rounded-full bg-white p-0.5 border-2 border-[#D9A52B] overflow-hidden shrink-0">
                              <img src={ASSETS.LOGO} alt="YARA" className="w-full h-full object-contain rounded-full" />
                            </div>
                            <div>
                              <p className="text-sm font-black text-white">{c.organization_name}</p>
                              <p className="text-[11px] text-cyan-300 font-bold tracking-wider uppercase">
                                Official Membership Verification • www.yaria.tech
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                            {c.photo_url ? (
                              <div className="w-32 h-40 rounded-2xl overflow-hidden border-2 border-[#258BE8] bg-slate-900 shrink-0 shadow-lg">
                                <img
                                  src={c.photo_url}
                                  alt={c.member_full_name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="w-32 h-40 rounded-2xl border border-slate-800 bg-slate-900 flex flex-col items-center justify-center text-slate-500 shrink-0">
                                <User className="w-10 h-10 mb-1" />
                                <span className="text-[10px] font-bold uppercase">Photo Private</span>
                              </div>
                            )}

                            <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                              <div className="sm:col-span-2">
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Full Name</p>
                                <p className="text-xl font-black text-white mt-0.5">{c.member_full_name}</p>
                              </div>

                              <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Member ID</p>
                                <p className="text-sm font-mono font-black text-cyan-300 mt-0.5">{c.card_number}</p>
                              </div>

                              <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Membership Role</p>
                                <span className="inline-block mt-1 px-3 py-0.5 rounded-full bg-blue-600/30 border border-blue-400/40 text-blue-200 text-xs font-black uppercase">
                                  {c.membership_role}
                                </span>
                              </div>

                              <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Date of Issue</p>
                                <p className="text-sm font-bold text-slate-200 mt-0.5">{formatDisplayDate(c.issue_date)}</p>
                              </div>

                              <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Valid Until</p>
                                <p className={`text-sm font-black mt-0.5 ${isActive ? 'text-emerald-400' : 'text-amber-300'}`}>
                                  {formatDisplayDate(c.expiry_date)}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : studioVerification?.found && studioVerification.certificate ? (
                /* Authoritative YARA Certificate Studio Verification Report */
                <div className="space-y-6">
                  {studioVerification.result === 'revoked' ? (
                    <div className="p-6 rounded-2xl bg-red-950/60 border border-red-500/50 text-red-100 flex items-start gap-3.5">
                      <XCircle className="w-7 h-7 text-red-400 shrink-0 mt-0.5" />
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <h4 className="text-base font-black text-red-200 uppercase">
                            Verification Warning: Certificate Revoked
                          </h4>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-500/30 text-red-200">
                            REVOKED
                          </span>
                        </div>
                        <p className="text-xs text-red-200/90 leading-relaxed">
                          Credential <strong>{studioVerification.certificate.certificate_number}</strong> issued to{' '}
                          <strong>{studioVerification.certificate.recipient_name}</strong> has been formally{' '}
                          <strong>REVOKED</strong> by the Young Africans Robotics Association (YARA) and is no longer valid.
                        </p>
                      </div>
                    </div>
                  ) : studioVerification.result === 'expired' ? (
                    <div className="p-6 rounded-2xl bg-amber-950/60 border border-amber-500/50 text-amber-100 flex items-start gap-3.5">
                      <Lock className="w-7 h-7 text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1.5">
                        <h4 className="text-base font-black text-amber-200 uppercase">
                          Certificate Status: Expired
                        </h4>
                        <p className="text-xs text-amber-200/90">
                          Credential <strong>{studioVerification.certificate.certificate_number}</strong> for{' '}
                          <strong>{studioVerification.certificate.recipient_name}</strong> has expired.
                        </p>
                      </div>
                    </div>
                  ) : studioVerification.result === 'locked' ? (
                    <div className="p-6 rounded-2xl bg-amber-950/60 border border-amber-500/50 text-amber-100 flex items-start gap-3.5">
                      <Lock className="w-7 h-7 text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1.5">
                        <h4 className="text-base font-black text-amber-200 uppercase">
                          Certificate Pending Administrative Release
                        </h4>
                        <p className="text-xs text-amber-200/90">
                          Record <strong>{studioVerification.certificate.certificate_number}</strong> is currently locked awaiting final YARA administrative unlock.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                            <CheckCircle2 className="w-6 h-6" />
                          </div>
                          <div>
                            <div className="text-xs font-black text-emerald-900 uppercase tracking-wide flex items-center gap-2">
                              <span>Verification Result: VALID &amp; AUTHENTIC</span>
                              <span className="px-2 py-0.5 rounded bg-emerald-200 text-emerald-900 text-[10px] font-black uppercase">
                                www.yaria.tech
                              </span>
                            </div>
                            <p className="text-xs text-emerald-800 font-medium mt-0.5">
                              Verified directly against the official Young Africans Robotics Association (YARA) database.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 print:hidden">
                          {studioVerification.certificate.design_json && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!studioSvgRef.current) return;
                                setIsExportingPdf(true);
                                try {
                                  await downloadCertificateSvgAsPdf(
                                    studioSvgRef.current,
                                    `${studioVerification.certificate!.certificate_number}.pdf`
                                  );
                                } finally {
                                  setIsExportingPdf(false);
                                }
                              }}
                              disabled={isExportingPdf}
                              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{isExportingPdf ? 'Generating...' : 'Download 300 DPI PDF'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleCopyLink}
                            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                          >
                            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedLink ? 'Copied' : 'Share'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Public Verification Details Grid (No private admin info exposed) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-left">
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                          <div className="text-[10px] uppercase font-bold text-slate-400">Certificate Holder</div>
                          <div className="text-sm font-black text-white mt-0.5">{studioVerification.certificate.recipient_name}</div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                          <div className="text-[10px] uppercase font-bold text-slate-400">Certificate Number</div>
                          <div className="text-sm font-mono font-black text-amber-300 mt-0.5">{studioVerification.certificate.certificate_number}</div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                          <div className="text-[10px] uppercase font-bold text-slate-400">Programme Completed</div>
                          <div className="text-xs font-bold text-white mt-0.5">{studioVerification.certificate.programme}</div>
                        </div>
                        {studioVerification.certificate.institution && studioVerification.certificate.category !== 'ai-for-educators' && (
                          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                            <div className="text-[10px] uppercase font-bold text-slate-400">Institution</div>
                            <div className="text-xs font-bold text-white mt-0.5">
                              {studioVerification.certificate.institution}
                              {studioVerification.certificate.province ? ` (${studioVerification.certificate.province})` : ''}
                            </div>
                          </div>
                        )}
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                          <div className="text-[10px] uppercase font-bold text-slate-400">Date Issued</div>
                          <div className="text-sm font-bold text-white mt-0.5">{studioVerification.certificate.issue_date}</div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                          <div className="text-[10px] uppercase font-bold text-slate-400">Issuing Organisation</div>
                          <div className="text-xs font-bold text-white mt-0.5">{studioVerification.certificate.issuing_organisation}</div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                          <div className="text-[10px] uppercase font-bold text-slate-400">Certificate Status</div>
                          <div className="text-xs font-black uppercase text-emerald-400 mt-0.5">
                            {studioVerification.certificate.status} — Verified
                          </div>
                        </div>
                      </div>

                      {/* High-Definition Official Certificate Render */}
                      <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800">
                        {studioVerification.certificate.design_json ? (
                          <YaraVectorCertificateRenderer
                            svgRef={studioSvgRef}
                            design={studioVerification.certificate.design_json}
                            certificateNumber={studioVerification.certificate.certificate_number}
                          />
                        ) : (
                          <YaraMasterCertificateCanvas
                            data={{
                              certificateNumber: studioVerification.certificate.certificate_number,
                              verificationUrl: studioVerification.certificate.verification_url,
                              categoryPrefix:
                                studioVerification.certificate.category === 'ai-for-educators' ? 'AI-EDU' : 'CERT',
                              isAiEducatorsOrder: studioVerification.certificate.category === 'ai-for-educators',
                              recipientName: studioVerification.certificate.recipient_name,
                              certificateTitle:
                                studioVerification.certificate.category === 'ai-for-educators'
                                  ? 'CERTIFICATE'
                                  : studioVerification.certificate.certificate_title,
                              certificateSubtitle: studioVerification.certificate.programme,
                              institutionName:
                                studioVerification.certificate.category === 'ai-for-educators'
                                  ? ''
                                  : studioVerification.certificate.institution,
                              regionText:
                                studioVerification.certificate.category === 'ai-for-educators'
                                  ? ''
                                  : studioVerification.certificate.province,
                              distinctionBadge: studioVerification.certificate.achievement,
                              issueDate: studioVerification.certificate.issue_date
                            }}
                          />
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : educatorCertificate ? (
                /* Educator Certificate View */
                educatorCertificate.status === 'locked' ? (
                  <div className="p-6 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-3.5">
                    <Lock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-black text-amber-900">
                          Certificate Status: Pending Administrative Approval & Sign-Off
                        </h4>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-200/80 text-amber-900">
                          Not Issued
                        </span>
                      </div>
                      <p className="text-xs text-amber-800 leading-relaxed">
                        A participant registration record for <strong>{educatorCertificate.recipient_name}</strong> was found ({educatorCertificate.certificate_number}), but this certificate has <strong>NOT</strong> been approved and unlocked by an authorized YARA Administrator yet. Unapproved credentials are not valid and cannot be authenticated.
                      </p>
                      <div className="text-[11px] text-amber-700 pt-1 border-t border-amber-200/60 flex flex-wrap gap-4">
                        <span>Institution: <strong>{educatorCertificate.institution_name}</strong></span>
                        <span>Event: <strong>{educatorCertificate.event_title}</strong></span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <EducatorCertificate 
                      data={educatorCertificate} 
                      showPrintActions={true}
                    />
                  </div>
                )
              ) : certificate ? (
                /* Valid Unified Great Learning Certificate View */
                <div className="space-y-6">
                  {/* Verified Header Banner */}
                  <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-emerald-900 uppercase tracking-wide flex items-center gap-2">
                          <span>Verification Status: VERIFIED & AUTHENTIC</span>
                          <span className="px-2 py-0.5 rounded bg-emerald-200/80 text-emerald-900 text-[10px] font-black uppercase">
                            Official Registry
                          </span>
                        </div>
                        <div className="text-xs text-emerald-800 font-medium mt-0.5">
                          This credential was officially awarded to <strong>{certificate.studentName}</strong> by the Young Africans Robotics Association.
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap print:hidden">
                      {linkedInAddUrl && (
                        <a
                          href={linkedInAddUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 bg-[#0077b5] hover:bg-[#006097] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition shadow-sm"
                        >
                          <Linkedin className="w-3.5 h-3.5" />
                          <span>Add to LinkedIn</span>
                        </a>
                      )}
                      <button
                        onClick={handleDownloadPdf}
                        disabled={isExportingPdf}
                        className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition shadow-sm cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isExportingPdf ? 'Exporting PDF…' : 'Download PDF'}</span>
                      </button>
                      <button
                        onClick={handleCopyLink}
                        className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1 transition"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedLink ? 'Copied' : 'Share'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Skills & Course Highlights */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 print:hidden">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Awarded To</div>
                      <div className="text-sm font-black text-slate-900 mt-0.5">{certificate.studentName}</div>
                      <div className="text-[11px] text-slate-500 mt-1">Verified Learner</div>
                    </div>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Credential Standing</div>
                      <div className="text-sm font-black text-emerald-700 mt-0.5">{certificate.grade}</div>
                      <div className="text-[11px] text-slate-500 mt-1">Score: {certificate.score}%</div>
                    </div>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Date Awarded</div>
                      <div className="text-sm font-black text-slate-900 mt-0.5">{certificate.issueDate}</div>
                      <div className="text-[11px] text-slate-500 mt-1 font-mono">Lifetime Validity</div>
                    </div>
                  </div>

                  {certificate.skillsAcquired && certificate.skillsAcquired.length > 0 && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 print:hidden">
                      <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        Competencies & Skills Mastered
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {certificate.skillsAcquired.map((skill, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold shadow-xs"
                          >
                            ✓ {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* High-Resolution White Canvas Certificate Matching Official Template */}
                  <div className="flex justify-center overflow-x-auto p-1 bg-white rounded-3xl border border-slate-200 shadow-xl">
                    <YaraAccreditedCertificateCanvas
                      innerRef={certCardRef}
                      data={{
                        certificateNumber: certificate.certificateNumber,
                        studentName: certificate.studentName,
                        courseTitle: certificate.courseTitle,
                        certificateType: certificate.certificateType || (certificate.courseCategory?.includes('educator') ? 'educator' : certificate.courseCategory?.includes('robotics') || certificate.courseId?.includes('robotics') ? 'robotics' : 'programming'),
                        roboticsLevel: certificate.roboticsLevel || 1,
                        issueDate: certificate.issueDate,
                        verificationUrl: certificate.verificationUrl || `https://www.yaria.tech/verify/${certificate.certificateNumber}`,
                        directorName: certificate.directorName || 'Harish Subramanian',
                        directorTitle: certificate.directorTitle || 'Academic Director, YARA Learning Academy',
                        organizationName: certificate.organizationName || 'YARA Learning Academy',
                        citationText: certificate.citationText,
                        grade: certificate.grade,
                        score: certificate.score,
                        skillsAcquired: certificate.skillsAcquired,
                        coSignerName: certificate.coSignerName,
                        coSignerTitle: certificate.coSignerTitle,
                        logoUrl: (certificate as any).logoUrl || ASSETS.LOGO,
                        sealEnabled: (certificate as any).sealEnabled !== false,
                        sealType: (certificate as any).sealType,
                        sealLabel: (certificate as any).sealLabel,
                        bgPattern: (certificate as any).bgPattern,
                        watermarkEnabled: (certificate as any).watermarkEnabled !== false,
                        watermarkText: (certificate as any).watermarkText,
                        watermarkOpacity: (certificate as any).watermarkOpacity,
                        hasPartner: (certificate as any).hasPartner,
                        partnerName: (certificate as any).partnerName,
                        partnerLogoUrl: (certificate as any).partnerLogoUrl,
                        partnerBadgeLabel: (certificate as any).partnerBadgeLabel,
                        partnerSignerName: (certificate as any).partnerSignerName,
                        partnerSignerTitle: (certificate as any).partnerSignerTitle,
                        partnerSignatureUrl: (certificate as any).partnerSignatureUrl
                      }}
                    />
                  </div>
                </div>
              ) : legacyCertificate ? (
                /* Valid Legacy Certificate View */
                <div className="space-y-6">
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                      <div>
                        <div className="text-xs font-black text-emerald-900 uppercase tracking-wide">
                          Verification Status: VERIFIED & AUTHENTIC
                        </div>
                        <div className="text-[11px] text-emerald-700 font-medium">
                          This credential is authentic and was officially awarded by the Young Africans Robotics Association.
                        </div>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0">
                      Official Seal
                    </span>
                  </div>

                  <div className="flex justify-center overflow-x-auto p-1 bg-white rounded-3xl border border-slate-200 shadow-xl">
                    <YaraAccreditedCertificateCanvas
                      innerRef={certCardRef}
                      data={{
                        certificateNumber: legacyCertificate.certificate_number,
                        studentName: legacyCertificate.student_name,
                        courseTitle: legacyCertificate.course_title,
                        certificateType: legacyCertificate.course_title?.toLowerCase().includes('educator') ? 'educator' : legacyCertificate.course_title?.toLowerCase().includes('robotics') ? 'robotics' : 'programming',
                        roboticsLevel: 1,
                        issueDate: legacyCertificate.issue_date,
                        verificationUrl: `https://www.yaria.tech/verify/${legacyCertificate.certificate_number}`,
                        directorName: 'Mr. S.O. Manongwa',
                        directorTitle: 'Founder & Lead Instructor',
                        organizationName: 'YARA ACADEMY OF ADVANCED ROBOTICS & AI',
                        grade: legacyCertificate.grade || 'Distinction with Honors',
                        score: legacyCertificate.score || 95,
                        coSignerName: 'Ms. A.M. Chiambiro',
                        coSignerTitle: 'Regional President, YARA Zimbabwe',
                        sealEnabled: true,
                        watermarkEnabled: true
                      }}
                    />
                  </div>
                </div>
              ) : (
                /* Invalid Certificate View */
                <div className="p-6 rounded-2xl bg-red-50 border border-red-200 text-red-950 flex items-start gap-3.5">
                  <XCircle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-black text-red-900">
                      Invalid Certificate ID / No Record Found
                    </h4>
                    <p className="text-xs text-red-700 mt-1">
                      No verified YARA graduate, programming course, or educator certificate was found matching code "<strong>{inputCode}</strong>".
                      Please check the ID code for typos or contact the YARA registry at <strong>0717468236</strong>.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
