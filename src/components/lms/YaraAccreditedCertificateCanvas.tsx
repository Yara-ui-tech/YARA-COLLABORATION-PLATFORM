import React from 'react';
import { ASSETS } from '../../constants/assets';
import {
  YaraMasterCertificateCanvas,
  generateSystemCertificateNumber,
  buildSystemVerificationUrl
} from '../certificates/YaraMasterCertificateCanvas';

export type CertificateType = 'robotics' | 'programming' | 'educator';
export type RoboticsLevel = 1 | 2 | 3 | 4;

export interface YaraCertificateData {
  certificateNumber: string;
  studentName: string;
  courseTitle: string;
  certificateType: CertificateType;
  roboticsLevel?: RoboticsLevel;
  issueDate: string;
  verificationUrl: string;
  directorName?: string;
  directorTitle?: string;
  organizationName?: string;
  citationText?: string;
  grade?: string;
  score?: number;
  skillsAcquired?: string[];
  signatureUrl?: string;
  coSignerName?: string;
  coSignerTitle?: string;
  coSignerSignatureUrl?: string;

  // Extended Master Template Editable Fields
  mottoText?: string;
  certificateTitle?: string;
  certificateSubtitle?: string;
  awardedToLabel?: string;
  representingLabel?: string;
  institutionName?: string;
  regionText?: string;
  distinctionBadge?: string;
  signerOrg?: string;
  verifyHeading?: string;
  verifySubtext?: string;
  verifyDisplayUrl?: string;

  // Corporate Brand & Logo
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;

  // Official Seal Configuration
  sealEnabled?: boolean;
  sealType?: 'gold_embossed' | 'royal_navy' | 'gold_ribbon' | 'emerald_verified';
  sealLabel?: string;
  sealEmblemText?: string;

  // Background Pattern & Watermark
  bgPattern?: 'guilloche' | 'circuit' | 'crest_waves' | 'minimal';
  watermarkEnabled?: boolean;
  watermarkText?: string;
  watermarkOpacity?: number;

  // Partner Training & Co-Branding
  hasPartner?: boolean;
  partnerName?: string;
  partnerLogoUrl?: string;
  partnerBadgeLabel?: string;
  partnerSignerName?: string;
  partnerSignerTitle?: string;
  partnerSignatureUrl?: string;
}

interface Props {
  data: YaraCertificateData;
  className?: string;
  innerRef?: React.RefObject<HTMLDivElement | null>;
}

export const ROBOTICS_LEVEL_CONFIG: Record<RoboticsLevel, {
  tag: string;
  title: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  defaultCitation: string;
}> = {
  1: {
    tag: 'LEVEL 1 — BEGINNER & EXPLORER',
    title: 'Beginner & Explorer',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-900',
    badgeBorder: 'border-indigo-200',
    defaultCitation: 'For successfully mastering electronics fundamentals, circuit prototyping, and visual robotics programming in'
  },
  2: {
    tag: 'LEVEL 2 — INTERMEDIATE LEARNER',
    title: 'Intermediate Learner',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-900',
    badgeBorder: 'border-indigo-200',
    defaultCitation: 'For demonstrated proficiency in embedded C++ engineering, microcontroller interfacing, and mobile robotics in'
  },
  3: {
    tag: 'LEVEL 3 — ADVANCED LEARNER',
    title: 'Advanced Learner',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-900',
    badgeBorder: 'border-indigo-200',
    defaultCitation: 'For demonstrated competence in autonomous mobile robotics, PID control algorithms, and edge telemetry in'
  },
  4: {
    tag: 'LEVEL 4 — MASTERCLASS & DEPLOYMENT',
    title: 'Masterclass for Real World Applications',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-900',
    badgeBorder: 'border-indigo-200',
    defaultCitation: 'For demonstrated mastery in applied robotics engineering, automation prototyping, and defended capstone deployment in'
  }
};

export const YaraAccreditedCertificateCanvas: React.FC<Props> = ({
  data,
  className = '',
  innerRef
}) => {
  const isRobotics = (data.certificateType || 'robotics') === 'robotics';
  const isProgramming = data.certificateType === 'programming';
  const roboticsConfig = ROBOTICS_LEVEL_CONFIG[data.roboticsLevel || 1] || ROBOTICS_LEVEL_CONFIG[1];

  const defaultSubtitle = isRobotics
    ? `${data.courseTitle || roboticsConfig.title} — ${roboticsConfig.tag}`
    : isProgramming
      ? `${data.courseTitle || 'Software & Computational Engineering'} Accreditation`
      : data.courseTitle || 'AI FOR EDUCATORS MASTERCLASS & PEDAGOGY ACCREDITATION';

  const prefix = isRobotics ? 'ROB' : isProgramming ? 'CODE' : 'AI-EDU';
  const certNumber = data.certificateNumber?.trim() || generateSystemCertificateNumber(prefix);
  const verificationUrl = data.verificationUrl?.trim() || buildSystemVerificationUrl(certNumber);

  const defaultDistinction =
    data.distinctionBadge ||
    data.grade ||
    (data.score ? `Distinction (${data.score}%) in ${data.courseTitle || 'STEM Innovation'}` : `Distinction in ${data.courseTitle || 'Robotics & Engineering'}`);

  return (
    <YaraMasterCertificateCanvas
      innerRef={innerRef}
      id="yara-accredited-certificate-canvas"
      className={className}
      data={{
        certificateNumber: certNumber,
        verificationUrl,
        categoryPrefix: prefix,
        organizationName: data.organizationName || 'YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)',
        mottoText: data.mottoText || 'INNOVATE  •  EDUCATE  •  EMPOWER',
        logoUrl: data.logoUrl || ASSETS.LOGO,
        certificateTitle: data.certificateTitle || 'CERTIFICATE OF COMPLETION',
        certificateSubtitle: data.certificateSubtitle || defaultSubtitle,
        awardedToLabel: data.awardedToLabel || 'AWARDED TO',
        recipientName: data.studentName || 'Learner Name',
        representingLabel: data.representingLabel || 'Representing:',
        institutionName: data.institutionName || data.courseTitle || 'YARA Robotics & AI Academy',
        regionText: data.regionText || '',
        distinctionBadge: defaultDistinction,
        signerName: data.directorName || 'Mr. S.O. Manongwa',
        signerTitle: data.directorTitle || 'Founder & Lead Instructor',
        signerOrg: data.signerOrg || 'Young Africans Robotics Association (YARA)',
        signatureUrl: data.signatureUrl || ASSETS.SIGNATURE_MANONGWA,
        issueDate: data.issueDate,
        verifyHeading: data.verifyHeading || 'VERIFY',
        verifySubtext: data.verifySubtext || 'Scan the QR Code or visit',
        verifyDisplayUrl: data.verifyDisplayUrl || 'yara.org/verify',
        verifySubtext: data.verifySubtext || 'Scan the QR Code or visit:',
        verifyDisplayUrl: data.verifyDisplayUrl || 'www.yaria.tech',
        hasPartner: data.hasPartner,
        partnerName: data.partnerName,
        partnerLogoUrl: data.partnerLogoUrl
      }}
    />
  );
};
