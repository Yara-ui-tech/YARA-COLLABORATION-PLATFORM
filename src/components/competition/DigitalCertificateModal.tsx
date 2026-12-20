import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Printer, ShieldCheck, Edit3, Download, Loader2 } from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { DigitalCertificate } from '../../types/competitionEcosystem';
import { ASSETS } from '../../constants/assets';
import { useAuth } from '../AuthContext';
import {
  YaraMasterCertificateCanvas,
  YaraCertificateEditorPanel,
  MasterCertificateData,
  generateSystemCertificateNumber,
  buildSystemVerificationUrl
} from '../certificates/YaraMasterCertificateCanvas';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  certificate: DigitalCertificate | null;
}

export default function DigitalCertificateModal({ isOpen, onClose, certificate }: Props) {
  const printRef = useRef<HTMLDivElement>(null);
  const { profile, user } = useAuth();
  const [showEditor, setShowEditor] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const userEmail = (user?.email || profile?.email || '').toLowerCase();
  const isAdmin =
    profile?.role === 'admin' ||
    userEmail === 'manongwasimbarashe394@gmail.com' ||
    userEmail === 'goyaracorp@gmail.com';

  const buildInitial = (cert: DigitalCertificate | null): MasterCertificateData => {
    const certId = cert?.certificate_id?.trim() || generateSystemCertificateNumber('COMP');
    const formattedDate =
      cert?.issued_date ||
      (cert as any)?.issued_at ||
      new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

    return {
      certificateNumber: certId,
      verificationUrl: buildSystemVerificationUrl(certId),
      categoryPrefix: 'COMP',
      organizationName: 'YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)',
      mottoText: 'INNOVATE  •  EDUCATE  •  EMPOWER',
      logoUrl: ASSETS.LOGO,
      certificateTitle: 'CERTIFICATE OF ACHIEVEMENT',
      certificateSubtitle: `${cert?.event_name || 'YARA NATIONAL ROBOTICS CHAMPIONSHIP'} • ${cert?.edition_year || new Date().getFullYear()}`.toUpperCase(),
      awardedToLabel: 'AWARDED TO',
      recipientName: cert?.recipient_name || 'Participant Name',
      representingLabel: cert?.team_name ? 'Team:' : 'Representing:',
      institutionName: cert?.team_name || 'YARA National Robotics Championship',
      regionText: '',
      distinctionBadge: cert?.achievement_title || 'National Robotics Finalist',
      signerName: 'Mr. S.O. Manongwa',
      signerTitle: 'Founder & Chief Championship Director',
      signerOrg: 'Young Africans Robotics Association (YARA)',
      signatureUrl: ASSETS.SIGNATURE_MANONGWA,
      issueDate: formattedDate,
      verifyHeading: 'VERIFY',
      verifySubtext: 'Scan the QR Code or visit:',
      verifyDisplayUrl: 'www.yaria.tech'
    };
  };

  const [certData, setCertData] = useState<MasterCertificateData>(() => buildInitial(certificate));

  useEffect(() => {
    if (certificate) {
      setCertData(buildInitial(certificate));
      setShowEditor(false);
    }
  }, [certificate]);

  if (!isOpen || !certificate) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!printRef.current || isExporting) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const canvas = await html2canvas(printRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, pageHeight);
      const safeId = (certData.certificateNumber || 'YARA-CERTIFICATE').replace(/[^a-zA-Z0-9_-]/g, '_');
      pdf.save(`${safeId}.pdf`);
    } catch (err: any) {
      console.error('Certificate PDF export error:', err);
      setExportError(err?.message || 'Unable to generate PDF download. You can use Print / Save PDF instead.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="bg-white rounded-3xl border border-slate-800 shadow-2xl max-w-5xl w-full overflow-hidden flex flex-col font-sans max-h-[94vh]"
        >
          {/* Top Control Bar */}
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between print:hidden shrink-0">
            <div className="flex items-center space-x-2 text-xs font-bold text-amber-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span className="text-white">Official Championship Credential</span>
              <span className="text-amber-300 font-mono text-[11px]">({certData.certificateNumber})</span>
            </div>
            <div className="flex items-center space-x-2">
              {isAdmin && (
                <button
                  onClick={() => setShowEditor(!showEditor)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer ${showEditor ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-amber-300'
                    }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{showEditor ? 'Hide Editor' : 'Edit Fields'}</span>
                </button>
              )}
              <button
                onClick={handleDownloadPdf}
                disabled={isExporting}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center space-x-1.5 transition shadow-sm cursor-pointer disabled:opacity-60"
              >
                {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>{isExporting ? 'Generating PDF...' : 'Download PDF'}</span>
              </button>
              <button
                onClick={handlePrint}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center space-x-1.5 transition shadow-sm cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </button>
              <button
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-6 bg-slate-100 overflow-y-auto space-y-4">
            {exportError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold print:hidden">
                {exportError}
              </div>
            )}
            {isAdmin && showEditor && (
              <div className="print:hidden">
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
              innerRef={printRef}
              id="competition-certificate-document"
              data={certData}
            />
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
