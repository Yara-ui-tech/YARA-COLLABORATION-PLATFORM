import React, { useRef, useState, useEffect } from 'react';
import { 
  Award, Printer, Share2, Lock, FileText, Check, Loader2, Edit3
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { EducatorCertificateData } from '../../types/eventRegistration';
import { ASSETS } from '../../constants/assets';
import {
  YaraMasterCertificateCanvas,
  YaraCertificateEditorPanel,
  MasterCertificateData,
  generateSystemCertificateNumber,
  buildSystemVerificationUrl
} from '../certificates/YaraMasterCertificateCanvas';

interface EducatorCertificateProps {
  data: EducatorCertificateData;
  onClose?: () => void;
  showPrintActions?: boolean;
  isAdmin?: boolean;
}

async function convertImagesToBase64(container: HTMLElement): Promise<void> {
  const images = Array.from(container.querySelectorAll('img'));
  await Promise.all(images.map(async (img) => {
    try {
      if (img.src && !img.src.startsWith('data:')) {
        if (img.complete && img.naturalWidth > 0) {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0);
              const dataUrl = canvas.toDataURL('image/png');
              if (dataUrl && dataUrl.startsWith('data:')) {
                img.src = dataUrl;
                return;
              }
            }
          } catch {}
        }
        const res = await fetch(img.src, { mode: 'cors' });
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        if (dataUrl && dataUrl.startsWith('data:')) {
          img.src = dataUrl;
        }
      }
    } catch (err) {
      console.warn('Image base64 conversion note:', err);
    }
  }));
}

function mapEducatorToMaster(data: EducatorCertificateData): MasterCertificateData {
  const certNumber = data.certificate_number?.trim() || generateSystemCertificateNumber('AI-EDU');
  const founderLines = (data.founder_title || 'Founder & Lead Instructor\nYoung Africans Robotics Association (YARA)').split('\n');
  return {
    certificateNumber: certNumber,
    verificationUrl: data.verification_url || buildSystemVerificationUrl(certNumber),
    categoryPrefix: 'AI-EDU',
    isAiEducatorsOrder: true,
    organizationName: data.organization_name || 'YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)',
    mottoText: 'INNOVATE  •  EDUCATE  •  EMPOWER',
    logoUrl: data.logo_url || ASSETS.LOGO,
    certificateTitle: 'CERTIFICATE',
    certificateSubtitle: data.certificate_subtitle || 'TRAINING PROGRAMME',
    awardedToLabel: 'OF COMPLETION',
    certifyThatLabel: 'THIS IS TO CERTIFY THAT',
    recipientName: data.recipient_name || 'Recipient Name',
    connectorLabel: 'has successfully completed the',
    programmeBannerTitle: 'AI FOR EDUCATORS',
    programmeBannerSubtitle: 'TRAINING PROGRAMME',
    recognitionParagraph:
      data.citation_text && !data.citation_text.includes('comprehensive national masterclass curriculum')
        ? data.citation_text
        : 'In recognition of their commitment to understanding and applying Artificial Intelligence in education, including AI-powered teaching tools, lesson planning, content development, learner engagement and the responsible use of AI in educational environments.',
    representingLabel: 'Representing:',
    institutionName: '',
    regionText: '',
    distinctionBadge: 'AI FOR EDUCATORS — TRAINING PROGRAMME',
    signerName: data.founder_name || 'Mr. S.O. Manongwa',
    signerTitle: founderLines[0] || 'Founder & Lead Instructor',
    signerOrg: founderLines[1] || 'Young Africans Robotics Association (YARA)',
    signatureUrl: data.founder_signature || ASSETS.SIGNATURE_MANONGWA,
    datePrefixLabel: 'Date of Completion:',
    issueDate: data.issue_date || new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    verifyHeading: 'VERIFY',
    verifySubtext: 'Scan the QR Code or visit:',
    verifyDisplayUrl: 'www.yaria.tech'
  };
}

export default function EducatorCertificate({
  data,
  onClose,
  showPrintActions = true,
  isAdmin = false
}: EducatorCertificateProps) {
  const certificateRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [masterData, setMasterData] = useState<MasterCertificateData>(() => mapEducatorToMaster(data));

  useEffect(() => {
    setMasterData(mapEducatorToMaster(data));
  }, [data]);

  const isLocked = data.status === 'locked' && !isAdmin;

  const renderCertificateCanvas = async (element: HTMLElement) => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    return await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#fbfcfe',
      logging: false,
      imageTimeout: 10000,
      onclone: async (clonedDoc) => {
        const clonedElem = clonedDoc.getElementById('educator-certificate-document');
        if (clonedElem) {
          clonedElem.style.borderRadius = '0px';
          clonedElem.style.boxShadow = 'none';
          clonedElem.style.transform = 'none';
          await convertImagesToBase64(clonedElem);
        }
      }
    });
  };

  const handleDownloadPdf = async () => {
    if (isLocked || !certificateRef.current) return;
    setIsGeneratingPdf(true);
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
    try {
      const canvas = await renderCertificateCanvas(certificateRef.current);
      const imgData = canvas.toDataURL('image/jpeg', 0.98);
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      });

      pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
      const safeName = (masterData.recipientName || 'Educator').replace(/[^a-zA-Z0-9]/g, '_');
      const safeCert = (masterData.certificateNumber || 'YARA_CERT').replace(/[^a-zA-Z0-9]/g, '_');
      pdf.save(`YARA_Certificate_${safeName}_${safeCert}.pdf`);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      setTimeout(() => window.print(), 50);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handlePrint = () => {
    if (isLocked) return;
    setTimeout(() => window.print(), 50);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(masterData.verificationUrl || data.verification_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (isLocked) {
    return (
      <div className="flex flex-col items-center justify-center w-full max-w-2xl mx-auto p-8 sm:p-12 bg-white rounded-3xl shadow-2xl border border-amber-200 text-center font-sans">
        <div className="w-16 h-16 rounded-2xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700 mb-4 shadow-inner">
          <Lock className="w-8 h-8" />
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 mb-3">
          Certificate Locked
        </span>
        <h2 className="text-2xl font-black text-slate-900 mb-2">
          Administrative Approval Pending
        </h2>
        <p className="text-sm text-slate-600 max-w-md leading-relaxed mb-6">
          This certificate is currently locked and cannot be viewed or downloaded until your attendance, evaluation, and capstone project have been formally verified and unlocked by a YARA Administrator.
        </p>

        <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-left text-slate-700 space-y-2 mb-6 font-mono">
          <div className="flex justify-between">
            <span className="text-slate-500 font-sans">Recipient Name:</span>
            <strong className="text-slate-900 font-sans">{data.recipient_name}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 font-sans">Credential ID:</span>
            <strong className="text-amber-700">{data.certificate_number}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 font-sans">Status:</span>
            <span className="text-amber-600 font-bold font-sans">Locked (Awaiting Board Sign-Off)</span>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-md cursor-pointer"
          >
            Close Window
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center w-full max-w-5xl mx-auto font-sans space-y-4">
      {showPrintActions && (
        <div className="w-full bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-xl border border-slate-800 print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-xs text-slate-100">Official YARA Credential</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Verified
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                ID: <span className="text-amber-300 font-semibold">{masterData.certificateNumber}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                onClick={() => setShowEditor(!showEditor)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border ${
                  showEditor
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-700'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{showEditor ? 'Hide Editor' : 'Edit Certificate'}</span>
              </button>
            )}

            <button
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf}
              className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer disabled:opacity-50"
            >
              {isGeneratingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating PDF...</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </>
              )}
            </button>

            <button
              onClick={handlePrint}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              onClick={handleCopyLink}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Share'}</span>
            </button>

            {onClose && (
              <button
                onClick={onClose}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl text-xs font-bold transition cursor-pointer ml-1"
              >
                Close
              </button>
            )}
          </div>
        </div>
      )}

      {/* Optional Live Editor Panel for Admins */}
      {isAdmin && showEditor && (
        <div className="w-full print:hidden">
          <YaraCertificateEditorPanel
            value={masterData}
            onChange={setMasterData}
            onReset={() => setMasterData(mapEducatorToMaster(data))}
            onClose={() => setShowEditor(false)}
            allowRegenerateId={true}
          />
        </div>
      )}

      {/* Master Unified YARA Certificate Canvas */}
      <YaraMasterCertificateCanvas
        innerRef={certificateRef}
        id="educator-certificate-document"
        data={masterData}
      />

      <style>{`
        @page {
          size: A4 landscape;
          margin: 0mm;
        }
        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: 100vh !important;
            overflow: hidden !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden !important;
          }
          #educator-certificate-document, #educator-certificate-document * {
            visibility: visible !important;
          }
          #educator-certificate-document {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            max-width: 100vw !important;
            max-height: 100vh !important;
            margin: 0 !important;
            box-shadow: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            border-radius: 0 !important;
          }
        }
      `}</style>
    </div>
  );
}
