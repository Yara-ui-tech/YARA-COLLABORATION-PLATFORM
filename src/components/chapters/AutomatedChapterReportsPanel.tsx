import React, { useEffect, useState, useMemo } from 'react';
import { Download, FileText, Layers, CheckCircle2, Calendar, AlertTriangle } from 'lucide-react';
import { Chapter, ChapterReport } from '../../types/chapters';
import {
  EventAuditEntry,
  listEventAuditEntries,
} from '../../services/regionalEventApprovalService';
import {
  buildSecretaryReportTemplate,
  compileAnnualChapterReport,
  downloadReportDocument,
  formatOfficialReportTitle,
  formatSingleReportMarkdown,
} from '../../utils/chapterReportAutomation';

interface AutomatedChapterReportsPanelProps {
  chapter: Chapter;
  reports: ChapterReport[];
}

export default function AutomatedChapterReportsPanel({
  chapter,
  reports,
}: AutomatedChapterReportsPanelProps) {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [auditedEvents, setAuditedEvents] = useState<EventAuditEntry[]>([]);

  useEffect(() => {
    let active = true;
    listEventAuditEntries({ province: chapter.province, year: selectedYear }).then((entries) => {
      if (active) setAuditedEvents(entries);
    });
    return () => {
      active = false;
    };
  }, [chapter.province, selectedYear]);

  const compiledAnnual = useMemo(
    () => compileAnnualChapterReport(chapter.name, selectedYear, reports, auditedEvents),
    [chapter.name, selectedYear, reports, auditedEvents]
  );

  const handleDownloadTemplate = (periodType: 'weekly' | 'monthly' | 'annual') => {
    const label =
      periodType === 'weekly'
        ? 'Current Week'
        : periodType === 'monthly'
        ? new Date().toLocaleDateString('en-GB', { month: 'long' })
        : '';
    const templateText = buildSecretaryReportTemplate(
      chapter.name,
      periodType,
      selectedYear,
      label,
      auditedEvents
    );
    const filename = formatOfficialReportTitle(chapter.name, periodType, selectedYear, label) + '_Template';
    downloadReportDocument(filename, templateText);
  };

  const handleDownloadCompiledAnnual = () => {
    downloadReportDocument(compiledAnnual.title, compiledAnnual.markdownDocument);
  };

  const handleDownloadSingleReport = (report: ChapterReport) => {
    downloadReportDocument(report.report_title, formatSingleReportMarkdown(report));
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600" />
            <span>Automated Weekly, Monthly &amp; Annual Reports</span>
          </h4>
          <p className="text-xs text-slate-600 mt-0.5">
            Every secretary report records activities, audited events, <strong>What Succeeded</strong>, and{' '}
            <strong>Challenges Faced</strong>. The annual report compiles all weekly and monthly reports automatically.
          </p>
        </div>

        <select
          value={selectedYear}
          onChange={(e) => setSelectedYear(Number(e.target.value))}
          className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none shrink-0"
        >
          {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
            <option key={y} value={y}>
              {y} Reports
            </option>
          ))}
        </select>
      </div>

      {/* Live Compilation Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Weekly Reports</p>
          <p className="text-lg font-black text-slate-900">{compiledAnnual.weeklyReportsCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Monthly Reports</p>
          <p className="text-lg font-black text-slate-900">{compiledAnnual.monthlyReportsCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Audited Events</p>
          <p className="text-lg font-black text-emerald-700">{compiledAnnual.auditedEvents.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Total Attendance</p>
          <p className="text-lg font-black text-indigo-700">{compiledAnnual.totalAttendance}</p>
        </div>
      </div>

      {/* Download Templates & Compile Annual Report */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleDownloadCompiledAnnual}
          className="px-3.5 py-2 rounded-xl bg-[#06143F] hover:bg-[#073B91] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download {selectedYear} {chapter.name} Annual Report</span>
        </button>

        <button
          type="button"
          onClick={() => handleDownloadTemplate('weekly')}
          className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5 text-blue-600" />
          <span>Weekly Template</span>
        </button>

        <button
          type="button"
          onClick={() => handleDownloadTemplate('monthly')}
          className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5 text-purple-600" />
          <span>Monthly Template</span>
        </button>
      </div>

      {/* Quick Successes vs Challenges Transparency Snapshot */}
      {(compiledAnnual.successesLog.length > 0 || compiledAnnual.challengesLog.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-1">
            <p className="text-[10px] font-black uppercase text-emerald-800 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              What Succeeded ({compiledAnnual.successesLog.length})
            </p>
            <p className="text-[11px] text-emerald-900 line-clamp-2">
              {compiledAnnual.successesLog[0] || 'No successes logged yet.'}
            </p>
          </div>
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 space-y-1">
            <p className="text-[10px] font-black uppercase text-amber-800 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Challenges Faced ({compiledAnnual.challengesLog.length})
            </p>
            <p className="text-[11px] text-amber-900 line-clamp-2">
              {compiledAnnual.challengesLog[0] || 'No challenges logged yet.'}
            </p>
          </div>
        </div>
      )}

      {/* Downloadable Archive List */}
      {reports.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-200">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
            Submitted Reports Archive ({reports.length})
          </p>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {reports.slice(0, 8).map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{r.report_title}</p>
                  <p className="text-[10px] text-slate-500 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {r.period_type.toUpperCase()} • {r.period_date}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadSingleReport(r)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Download</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
