import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Briefcase,
  CheckCircle2,
  Plus,
  HeartHandshake,
  Globe,
  Sparkles,
  Users,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import {
  OrganisationRecord,
  SchoolDigitalHub,
  YouthOpportunityRecord
} from '../types/yariaEcosystem';
import {
  listOrganisations,
  listSchoolDigitalHubs,
  listYouthOpportunities,
  publishYouthOpportunity,
  registerOrganisation
} from '../services/yariaEcosystemService';
import { ASSETS } from '../constants/assets';

export default function OrganisationPortal() {
  const [orgs, setOrgs] = useState<OrganisationRecord[]>([]);
  const [opportunities, setOpportunities] = useState<YouthOpportunityRecord[]>([]);
  const [hubs, setHubs] = useState<SchoolDigitalHub[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Register Organisation Form
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrganisationRecord['org_type']>('employer');
  const [orgProvince, setOrgProvince] = useState('Harare');
  const [orgWebsite, setOrgWebsite] = useState('');
  const [adoptedHubId, setAdoptedHubId] = useState('');

  // Publish Youth Opportunity Form (feeds CAIMEX grounded retrieval)
  const [oppTitle, setOppTitle] = useState('');
  const [oppOrgName, setOppOrgName] = useState('');
  const [oppType, setOppType] = useState<YouthOpportunityRecord['opportunity_type']>('internship');
  const [oppProvince, setOppProvince] = useState('National');
  const [oppSkills, setOppSkills] = useState('Python, Robotics, Problem Solving');
  const [oppDeadline, setOppDeadline] = useState('2027-02-28');
  const [oppDesc, setOppDesc] = useState('');

  const loadData = useCallback(async () => {
    const [o, opp, h] = await Promise.all([
      listOrganisations(),
      listYouthOpportunities(),
      listSchoolDigitalHubs()
    ]);
    setOrgs(o);
    setOpportunities(opp);
    setHubs(h);
    if (!oppOrgName && o.length > 0) setOppOrgName(o[0].name);
  }, [oppOrgName]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegisterOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    await registerOrganisation({
      name: orgName.trim(),
      org_type: orgType,
      province: orgProvince,
      website: orgWebsite.trim() || undefined,
      adopted_hub_id: adoptedHubId || null,
      is_sample_data: false
    });
    setNotice(`Registered "${orgName.trim()}" in the YARIA Organisation Portal.`);
    setOrgName('');
    setOrgWebsite('');
    await loadData();
  };

  const handlePublishOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oppTitle.trim() || !oppDesc.trim()) return;
    const skills = oppSkills
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    await publishYouthOpportunity({
      organisation_name: oppOrgName.trim() || 'YARIA Partner Organisation',
      title: oppTitle.trim(),
      opportunity_type: oppType,
      required_skills: skills,
      province: oppProvince,
      deadline: oppDeadline || undefined,
      description: oppDesc.trim(),
      apply_url: '/talent-passport',
      is_sample_data: false
    });
    setNotice(`Published "${oppTitle.trim()}". It is now immediately discoverable by youth and grounded in CAIMEX AI recommendations.`);
    setOppTitle('');
    setOppDesc('');
    await loadData();
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <div className="bg-[#04183B] text-white py-12 px-4 sm:px-6 lg:px-8 border-b border-blue-900">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-bold uppercase tracking-wider">
              <Building2 className="w-3.5 h-3.5" />
              Schools · Universities · NGOs · Employers · Sponsors
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">YARIA Organisation & Opportunity Portal</h1>
            <p className="text-blue-200 text-sm sm:text-base">
              Publish verified internships, scholarships, grants, and hackathons directly to Zimbabwean youth, adopt a
              rural school digital hub, and discover verified talent via skills passports.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/talent-passport"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-sm transition"
            >
              <Sparkles className="w-4 h-4" />
              Youth Talent Passport & CAIMEX
            </Link>
            <Link
              to="/inclusion-fund"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/15 transition"
            >
              <HeartHandshake className="w-4 h-4" />
              Adopt-a-School Fund
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 space-y-8">
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl p-4 flex items-center gap-2.5 text-sm font-semibold shadow-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Publish Verified Opportunity */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Briefcase className="w-5 h-5 text-indigo-600" />
              <h2 className="text-lg font-black text-slate-900">Publish Verified Youth Opportunity</h2>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Every active opportunity published here is used as a verified grounded source by the CAIMEX AI Opportunity
              Matcher — zero hallucinated listings.
            </p>
            <form onSubmit={handlePublishOpp} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Opportunity Title</label>
                <input
                  type="text"
                  value={oppTitle}
                  onChange={e => setOppTitle(e.target.value)}
                  placeholder="e.g., Junior Web & IoT Apprenticeship 2026"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Organisation</label>
                  <input
                    type="text"
                    value={oppOrgName}
                    onChange={e => setOppOrgName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Type</label>
                  <select
                    value={oppType}
                    onChange={e => setOppType(e.target.value as YouthOpportunityRecord['opportunity_type'])}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="internship">Internship</option>
                    <option value="scholarship">Scholarship</option>
                    <option value="apprenticeship">Apprenticeship</option>
                    <option value="hackathon">Hackathon / Challenge</option>
                    <option value="grant">Innovation Grant</option>
                    <option value="job">Entry-Level Role</option>
                    <option value="volunteer">Volunteer / Mentor</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Province / Scope</label>
                  <input
                    type="text"
                    value={oppProvince}
                    onChange={e => setOppProvince(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Deadline</label>
                  <input
                    type="date"
                    value={oppDeadline}
                    onChange={e => setOppDeadline(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Required Skills (comma-separated)</label>
                <input
                  type="text"
                  value={oppSkills}
                  onChange={e => setOppSkills(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={oppDesc}
                  onChange={e => setOppDesc(e.target.value)}
                  placeholder="Eligibility, benefits, and how youth should prepare..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
              >
                <Plus className="w-4 h-4" />
                Publish Verified Opportunity
              </button>
            </form>
          </div>

          {/* Register Partner / Adopt-a-School */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Building2 className="w-5 h-5 text-blue-700" />
              <h2 className="text-lg font-black text-slate-900">Register Organisation & Adopt a Rural Hub</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="relative h-28 rounded-xl overflow-hidden border border-slate-200">
                <img
                  src={ASSETS.YARIA_ECOSYSTEM.FULL_SCHOOL_LAB}
                  alt="Adopt-a-School rural digital hub"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent flex items-end p-2">
                  <span className="text-[11px] font-bold text-white">Adopt-a-School Computer Hub</span>
                </div>
              </div>
              <div className="relative h-28 rounded-xl overflow-hidden border border-slate-200">
                <img
                  src={ASSETS.YARIA_ECOSYSTEM.YOUTH_ROBOTICS_TEAM}
                  alt="Youth robotics innovators"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent flex items-end p-2">
                  <span className="text-[11px] font-bold text-white">Discover Verified Youth Talent</span>
                </div>
              </div>
            </div>
            <form onSubmit={handleRegisterOrg} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Organisation Name</label>
                <input
                  type="text"
                  value={orgName}
                  onChange={e => setOrgName(e.target.value)}
                  placeholder="e.g., Midlands Solar & Tech Foundation"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={orgType}
                    onChange={e => setOrgType(e.target.value as OrganisationRecord['org_type'])}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="school">School / College</option>
                    <option value="university">University / Polytech</option>
                    <option value="ngo">NGO / Development Partner</option>
                    <option value="employer">Employer / Tech Company</option>
                    <option value="sponsor">Corporate Sponsor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Province</label>
                  <input
                    type="text"
                    value={orgProvince}
                    onChange={e => setOrgProvince(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Website (Optional)</label>
                <input
                  type="url"
                  value={orgWebsite}
                  onChange={e => setOrgWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Adopt-a-School Digital Hub (Optional)</label>
                <select
                  value={adoptedHubId}
                  onChange={e => setAdoptedHubId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">Select later</option>
                  {hubs.map(h => (
                    <option key={h.id} value={h.id}>
                      {h.school_name} ({h.province} · {h.district})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#04183B] hover:bg-blue-900 text-white font-bold text-sm transition"
              >
                Register Partner Organisation
              </button>
            </form>

            {/* Partner Directory */}
            <div className="mt-6 pt-5 border-t border-slate-200 space-y-2.5">
              <div className="text-xs font-black uppercase tracking-wider text-slate-500">
                Registered Ecosystem Organisations ({orgs.length})
              </div>
              {orgs.map(o => (
                <div
                  key={o.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      {o.name}
                      {o.verified && <ShieldCheck className="w-4 h-4 text-emerald-600" />}
                    </div>
                    <div className="text-xs text-slate-500 capitalize">
                      {o.org_type} · {o.province}
                      {o.is_sample_data ? ' · SAMPLE' : ''}
                    </div>
                  </div>
                  {o.website && (
                    <a
                      href={o.website}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      Site
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Active Opportunities Feed */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-black text-slate-900">Live Grounded Youth Opportunities ({opportunities.length})</h2>
            <Link to="/talent-passport" className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1">
              Match with CAIMEX AI <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {opportunities.map(opp => (
              <div key={opp.id} className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[11px] font-bold uppercase">
                      {opp.opportunity_type}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">{opp.province}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">{opp.title}</h3>
                  <div className="text-xs font-semibold text-indigo-700">{opp.organisation_name}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{opp.description}</p>
                </div>
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap gap-1">
                    {opp.required_skills.map(sk => (
                      <span
                        key={sk}
                        className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{opp.deadline ? `Deadline: ${opp.deadline}` : 'Rolling'}</span>
                    {opp.is_sample_data && <span className="font-bold text-amber-700">SAMPLE</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
