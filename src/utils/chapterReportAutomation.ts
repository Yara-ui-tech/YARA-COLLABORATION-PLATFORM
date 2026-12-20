import { ChapterReport, ReportPeriodType } from '../types/chapters';
import { EventAuditEntry } from '../services/regionalEventApprovalService';

/**
 * Formats official transparent YARIA chapter report titles:
 * e.g. "2026 Harare Chapter — Weekly Report (Week 51)"
 *      "2026 Harare Chapter — Monthly Report (December 2026)"
 *      "2026 Harare Chapter — Annual Report"
 */
export function formatOfficialReportTitle(
  chapterName: string,
  periodType: ReportPeriodType | string,
  year: number | string,
  periodLabel?: string
): string {
  const cleanChapter = (chapterName || 'YARA Chapter').trim();
  const typeLabel =
    periodType === 'weekly'
      ? 'Weekly Report'
      : periodType === 'monthly'
      ? 'Monthly Report'
      : periodType === 'annual'
      ? 'Annual Report'
      : periodType === 'quarterly'
      ? 'Quarterly Report'
      : `${String(periodType).charAt(0).toUpperCase()}${String(periodType).slice(1)} Report`;

  const suffix = periodLabel?.trim() ? ` (${periodLabel.trim()})` : '';
  return `${year} ${cleanChapter} — ${typeLabel}${suffix}`;
}

export interface CompiledAnnualReportData {
  title: string;
  chapterName: string;
  year: number;
  sourceReportsCount: number;
  weeklyReportsCount: number;
  monthlyReportsCount: number;
  totalAttendance: number;
  auditedEvents: EventAuditEntry[];
  activitiesLog: string[];
  successesLog: string[];
  challengesLog: string[];
  markdownDocument: string;
}

/**
 * Automatically compiles EVERY weekly, monthly, and quarterly report
 * for a chapter and year together with audited events into one transparent
 * Annual Report document.
 */
export function compileAnnualChapterReport(
  chapterName: string,
  year: number,
  reports: ChapterReport[],
  auditedEvents: EventAuditEntry[] = []
): CompiledAnnualReportData {
  const yearStr = String(year);
  const matchingReports = reports.filter(
    (r) =>
      String(r.period_date || '').includes(yearStr) ||
      String(r.submitted_at || '').startsWith(yearStr) ||
      String(r.report_title || '').includes(yearStr)
  );

  const weeklyReportsCount = matchingReports.filter((r) => r.period_type === 'weekly').length;
  const monthlyReportsCount = matchingReports.filter((r) => r.period_type === 'monthly').length;
  const totalAttendance = matchingReports.reduce(
    (sum, r) => sum + (Number(r.attendance_count) || 0),
    0
  );

  const yearEvents = auditedEvents.filter((e) => String(e.event_date || '').startsWith(yearStr));

  const activitiesLog: string[] = [];
  const successesLog: string[] = [];
  const challengesLog: string[] = [];

  for (const r of matchingReports) {
    const label = `[${r.period_date || r.period_type}] ${r.report_title}`;
    if (r.activities_undertaken?.trim()) {
      activitiesLog.push(`${label}: ${r.activities_undertaken.trim()}`);
    } else if (r.executive_summary?.trim()) {
      activitiesLog.push(`${label}: ${r.executive_summary.trim()}`);
    }

    const successText = (r as ChapterReport & { successes_achieved?: string }).successes_achieved;
    if (successText?.trim()) {
      successesLog.push(`${label}: ${successText.trim()}`);
    }

    if (r.challenges_and_needs?.trim()) {
      challengesLog.push(`${label}: ${r.challenges_and_needs.trim()}`);
    }
  }

  for (const e of yearEvents) {
    if (e.successes_summary?.trim()) {
      successesLog.push(`[Event: ${e.event_title} - ${e.event_date}]: ${e.successes_summary.trim()}`);
    }
    if (e.challenges_summary?.trim()) {
      challengesLog.push(`[Event: ${e.event_title} - ${e.event_date}]: ${e.challenges_summary.trim()}`);
    }
  }

  const title = formatOfficialReportTitle(chapterName, 'annual', year);

  const lines: string[] = [
    `# ${title}`,
    `Young Africans Robotics Association (YARA) — Transparency & Accountability Archive`,
    `Compiled Automatically: ${new Date().toISOString().split('T')[0]}`,
    ``,
    `## 1. Annual Compilation Summary`,
    `- Chapter: ${chapterName}`,
    `- Year: ${year}`,
    `- Total Source Reports Compiled: ${matchingReports.length} (${weeklyReportsCount} Weekly, ${monthlyReportsCount} Monthly)`,
    `- Total Audited Events: ${yearEvents.length}`,
    `- Combined Recorded Attendance: ${totalAttendance}`,
    ``,
    `## 2. Activities Undertaken`,
    ...(activitiesLog.length > 0
      ? activitiesLog.map((item) => `- ${item}`)
      : ['- No activities recorded for this period yet.']),
    ``,
    `## 3. Audited Events`,
    ...(yearEvents.length > 0
      ? yearEvents.map(
          (e) =>
            `- **${e.event_title}** (${e.event_date}) — ${e.province}${e.district ? ` / ${e.district}` : ''} | Attendance: ${e.attendance_count} | Approved by: ${e.approved_by_name || 'Authorized Leader'}`
        )
      : ['- No audited events recorded for this year yet.']),
    ``,
    `## 4. What Succeeded (Wins & Impact)`,
    ...(successesLog.length > 0
      ? successesLog.map((item) => `- ${item}`)
      : ['- No successes recorded yet.']),
    ``,
    `## 5. Challenges Faced & Support Needed`,
    ...(challengesLog.length > 0
      ? challengesLog.map((item) => `- ${item}`)
      : ['- No challenges recorded yet.']),
    ``,
    `---`,
    `Generated automatically by the YARA Collaboration Platform for full public & executive transparency.`,
  ];

  return {
    title,
    chapterName,
    year,
    sourceReportsCount: matchingReports.length,
    weeklyReportsCount,
    monthlyReportsCount,
    totalAttendance,
    auditedEvents: yearEvents,
    activitiesLog,
    successesLog,
    challengesLog,
    markdownDocument: lines.join('\n'),
  };
}

/**
 * Generates a ready-to-use downloadable report template for chapter secretaries.
 */
export function buildSecretaryReportTemplate(
  chapterName: string,
  periodType: ReportPeriodType | string,
  year: number,
  periodLabel?: string,
  auditedEvents: EventAuditEntry[] = []
): string {
  const title = formatOfficialReportTitle(chapterName, periodType, year, periodLabel);
  const eventsSection =
    auditedEvents.length > 0
      ? auditedEvents.map(
          (e) => `- ${e.event_date}: ${e.event_title} (Attendance: ${e.attendance_count}, Approved by: ${e.approved_by_name || 'Regional Leader'})`
        )
      : ['- [List event name, date, venue, and attendance count]'];

  return [
    `# ${title}`,
    `Organization: Young Africans Robotics Association (YARA)`,
    `Chapter: ${chapterName}`,
    `Report Period: ${periodType.toUpperCase()} (${periodLabel || year})`,
    `Prepared By (Secretary Name & Role): ____________________________`,
    `Date Prepared: ${new Date().toISOString().split('T')[0]}`,
    ``,
    `## 1. Executive Summary`,
    `[Write a clear summary of what the chapter did during this period.]`,
    ``,
    `## 2. Activities Undertaken`,
    `- [Activity 1: date, what was done, who participated]`,
    `- [Activity 2: date, what was done, who participated]`,
    ``,
    `## 3. Audited Events`,
    ...eventsSection,
    ``,
    `## 4. Attendance & Participation`,
    `- Total Attendance: ______`,
    `- New Members Joined: ______`,
    ``,
    `## 5. What Succeeded (Key Wins & Achievements)`,
    `- [List every success, milestone, student project completion, or community outcome]`,
    ``,
    `## 6. Challenges Faced & Support Needed`,
    `- [List challenges faced (internet, hardware, transport, funding, venue) and recommended solutions]`,
    ``,
    `## 7. Plan for Next Period`,
    `- [Upcoming meetings, workshops, competitions, and regional approvals needed]`,
    ``,
    `---`,
    `Submitted transparently through the YARA Collaboration Platform (www.yaria.tech).`,
  ].join('\n');
}

export function formatSingleReportMarkdown(report: ChapterReport): string {
  const successText = (report as ChapterReport & { successes_achieved?: string }).successes_achieved;
  return [
    `# ${report.report_title}`,
    `Chapter: ${report.chapter_name}`,
    `Period: ${report.period_type.toUpperCase()} — ${report.period_date}`,
    `Submitted By: ${report.submitted_by_name} (${report.submitted_by_role})`,
    `Submitted At: ${report.submitted_at}`,
    `Attendance: ${report.attendance_count ?? 0}`,
    ``,
    `## Executive Summary`,
    report.executive_summary || 'Not provided.',
    ``,
    `## Activities Undertaken`,
    report.activities_undertaken || 'Not provided.',
    ``,
    `## What Succeeded`,
    successText || 'Not provided.',
    ``,
    `## Challenges Faced & Support Needed`,
    report.challenges_and_needs || 'Not provided.',
    ``,
    report.hardware_projects_update
      ? `## Hardware & Robotics Projects Update\n${report.hardware_projects_update}\n`
      : '',
    report.report_document_url ? `Document Link: ${report.report_document_url}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function downloadReportDocument(filename: string, content: string): void {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName.endsWith('.md') ? safeName : `${safeName}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
