import React, { useRef, useState, useEffect } from 'react';
import { Award, Share2, CheckCircle2, Printer, X as CloseIcon, Edit3 } from 'lucide-react';
import { motion } from 'motion/react';
import { Certificate } from '../../types/curriculum';
import { ASSETS } from '../../constants/assets';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { RequireInternetModal } from '../OfflineBanner';
import { useAuth } from '../AuthContext';
import {
  YaraMasterCertificateCanvas,
  YaraCertificateEditorPanel,
  MasterCertificateData,
  generateSystemCertificateNumber,
  buildSystemVerificationUrl
} from '../certificates/YaraMasterCertificateCanvas';

interface CertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  certificate: Certificate;
}

export default function CertificateModal({ isOpen, onClose, certificate }: CertificateModalProps) {
  const certRef = useRef<HTMLDivElement>(null);
  const isOnline = useOnlineStatus();
  const { profile, user } = useAuth();
  const [showInternetNeeded, setShowInternetNeeded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showEditor, setShowEditor] = useState(false);

  const userEmail = (user?.email || profile?.email || '').toLowerCase();
  const isAdmin =
    profile?.role === 'admin' ||
    userEmail === 'manongwasimbarashe394@gmail.com' ||
    userEmail === 'goyaracorp@gmail.com';

  const buildInitial = (cert: Certificate): MasterCertificateData => {
    const certNum = cert.certificate_number?.trim() || generateSystemCertificateNumber('CURR');
    const formattedDate = cert.issue_date
      ? new Date(cert.issue_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
      : new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

    return {
      certificateNumber: certNum,
      verificationUrl: buildSystemVerificationUrl(certNum),
      categoryPrefix: 'CURR',
      organizationName: 'YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)',
      mottoText: 'INNOVATE  •  EDUCATE  •  EMPOWER',
      logoUrl: ASSETS.LOGO,
      certificateTitle: 'CERTIFICATE OF COMPLETION',
      certificateSubtitle: (cert.course_title || 'NATIONAL TECHNICAL CURRICULUM ACCREDITATION').toUpperCase(),
      awardedToLabel: 'AWARDED TO',
      recipientName: cert.student_name || 'Student Name',
      representingLabel: 'Curriculum Track:',
      institutionName: cert.course_title || 'YARA Robotics Academy',
      regionText: '',
      distinctionBadge: `${cert.grade || 'Distinction'}${cert.score ? ` (${cert.score}%)` : ''} in Robotics & STEM`,
      signerName: 'Mr. S.O. Manongwa',
      signerTitle: 'Founder & Lead Instructor',
      signerOrg: 'Young Africans Robotics Association (YARA)',
      signatureUrl: ASSETS.SIGNATURE_MANONGWA,
      issueDate: formattedDate,
      verifyHeading: 'VERIFY',
      verifySubtext: 'Scan the QR Code or visit',
      verifyDisplayUrl: 'yara.org/verify'
    };
  };

  const [certData, setCertData] = useState<MasterCertificateData>(() => buildInitial(certificate));

  useEffect(() => {
    if (isOpen && certificate) {
      setCertData(buildInitial(certificate));
      setShowEditor(false);
    }
  }, [isOpen, certificate]);

  if (!isOpen) return null;

  const handlePrint = () => {
    if (!isOnline) {
      setShowInternetNeeded(true);
      return;
    }
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const handleCopyLink = () => {
    if (!isOnline) {
      setShowInternetNeeded(true);
      return;
    }
    navigator.clipboard.writeText(certData.verificationUrl || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 md:p-8 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl max-w-5xl w-full shadow-2xl overflow-hidden my-auto border border-slate-800 relative font-sans max-h-[94vh] flex flex-col"
      >
        {/* Action Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between no-print shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-slate-100">Verified Certificate of Completion</h4>
              <p className="text-xs text-slate-400 font-mono">
                ID: <span className="text-amber-300 font-bold">{certData.certificateNumber}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {isAdmin && (
              <button
                onClick={() => setShowEditor(!showEditor)}
                className={`px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 cursor-pointer ${
                  showEditor ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-amber-300'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{showEditor ? 'Hide Editor' : 'Edit Fields'}</span>
              </button>
            )}
            <button
              onClick={handleCopyLink}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 cursor-pointer"
              title="Copy share link"
            >
              {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Link Copied!' : 'Share'}</span>
            </button>
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black rounded-xl transition flex items-center space-x-1.5 shadow-md shadow-amber-500/25 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl transition-colors cursor-pointer"
            >
              <CloseIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Unified Master Certificate Body */}
        <div className="p-4 sm:p-6 bg-slate-100 overflow-y-auto space-y-4">
          {isAdmin && showEditor && (
            <div className="no-print">
              <YaraCertificateEditorPanel
                value={certData}
                onChange={setCertData}
                onReset={() => setCertData(buildInitial(certificate))}
                onClose={() => setShowEditor(false)}
                allowRegenerateId={true}
              />
            </div>
          )}

          <YaraMasterCertificateCanvas
            innerRef={certRef}
            id="curriculum-certificate-document"
            data={certData}
          />
        </div>
      </motion.div>

      <RequireInternetModal
        isOpen={showInternetNeeded}
        onClose={() => setShowInternetNeeded(false)}
        featureName="Official Certificate PDF Download & Verification"
      />
    </div>
  );
}
