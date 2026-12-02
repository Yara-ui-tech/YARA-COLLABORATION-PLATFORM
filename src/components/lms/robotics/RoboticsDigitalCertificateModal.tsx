import React, { useRef, useState, useEffect } from 'react';
import { X, Download, Award, Edit3 } from 'lucide-react';
import { useAuth } from '../../AuthContext';
import { ASSETS } from '../../../constants/assets';
import {
  YaraMasterCertificateCanvas,
  YaraCertificateEditorPanel,
  MasterCertificateData,
  generateSystemCertificateNumber,
  buildSystemVerificationUrl
} from '../../certificates/YaraMasterCertificateCanvas';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  certificateNumber: string;
  learnerName: string;
  levelTitle: string;
  programmeCompleted: string;
  schoolName?: string;
  issueDate?: string;
  grade?: string;
  duration?: string;
}

export const RoboticsDigitalCertificateModal: React.FC<Props> = ({
  isOpen,
  onClose,
  certificateNumber,
  learnerName,
  levelTitle,
  programmeCompleted,
  schoolName = 'YARA Robotics & Engineering Chapter',
  issueDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
  grade = 'Distinction'
}) => {
  const certRef = useRef<HTMLDivElement>(null);
  const { profile, user } = useAuth();
  const [showEditor, setShowEditor] = useState(false);

  const userEmail = (user?.email || profile?.email || '').toLowerCase();
  const isAdmin =
    profile?.role === 'admin' ||
    userEmail === 'manongwasimbarashe394@gmail.com' ||
    userEmail === 'goyaracorp@gmail.com';

  const buildInitial = (): MasterCertificateData => {
    const sysCertNum = certificateNumber?.trim() || generateSystemCertificateNumber('ROB');
    return {
      certificateNumber: sysCertNum,
      verificationUrl: buildSystemVerificationUrl(sysCertNum),
      categoryPrefix: 'ROB',
      organizationName: 'YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)',
      mottoText: 'INNOVATE  •  EDUCATE  •  EMPOWER',
      logoUrl: ASSETS.LOGO,
      certificateTitle: 'CERTIFICATE OF COMPLETION',
      certificateSubtitle: `${levelTitle || 'ROBOTICS & ENGINEERING ACCREDITATION'}`.toUpperCase(),
      awardedToLabel: 'AWARDED TO',
      recipientName: learnerName || 'Learner Name',
      representingLabel: 'Representing:',
      institutionName: schoolName,
      regionText: '',
      distinctionBadge: `${grade} in ${programmeCompleted || 'Robotics Engineering'}`,
      signerName: 'Mr. S.O. Manongwa',
      signerTitle: 'Founder & Lead Instructor',
      signerOrg: 'Young Africans Robotics Association (YARA)',
      signatureUrl: ASSETS.SIGNATURE_MANONGWA,
      issueDate,
      verifyHeading: 'VERIFY',
      verifySubtext: 'Scan the QR Code or visit:',
      verifyDisplayUrl: 'www.yaria.tech'
    };
  };

  const [certData, setCertData] = useState<MasterCertificateData>(buildInitial);

  useEffect(() => {
    if (isOpen) {
      setCertData(buildInitial());
      setShowEditor(false);
    }
  }, [isOpen, certificateNumber, learnerName, levelTitle, programmeCompleted, schoolName, issueDate, grade]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[94vh]">
        {/* Modal Top Bar */}
        <div className="px-6 py-4 bg-[#071d49] text-white flex items-center justify-between print:hidden shrink-0">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <h3 className="text-sm font-bold tracking-wide">
              Official YARA Digital Credential
            </h3>
            <span className="text-[11px] font-mono text-amber-300 hidden sm:inline">
              ({certData.certificateNumber})
            </span>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                onClick={() => setShowEditor(!showEditor)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  showEditor ? 'bg-amber-500 text-slate-950' : 'bg-white/10 hover:bg-white/20 text-amber-300'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{showEditor ? 'Hide Editor' : 'Edit Fields'}</span>
              </button>
            )}
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Canvas & Optional Live Editor */}
        <div className="p-4 sm:p-6 bg-slate-100 overflow-y-auto space-y-4">
          {isAdmin && showEditor && (
            <div className="print:hidden">
              <YaraCertificateEditorPanel
                value={certData}
                onChange={setCertData}
                onReset={() => setCertData(buildInitial())}
                onClose={() => setShowEditor(false)}
                allowRegenerateId={true}
              />
            </div>
          )}

          <YaraMasterCertificateCanvas
            innerRef={certRef}
            id="robotics-certificate-document"
            data={certData}
          />
        </div>
      </div>
    </div>
  );
};
