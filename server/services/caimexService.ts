/**
 * Server-Side CAIMEX AI Service Layer (Strictly Backend Only)
 * - Never exposes API keys to client bundles.
 * - Minimizes / scrubs PII (emails, phone numbers) before upstream dispatch.
 * - Grounds every course and opportunity recommendation strictly in real DB records passed in.
 * - Enforces per-client rate limiting and safe fallback when CAIMEX API credentials are pending.
 */

export interface GroundedCourseRef {
  id: string;
  title: string;
  category?: string;
}

export interface GroundedOpportunityRef {
  id: string;
  title: string;
  organisation: string;
  type: string;
  skills: string[];
  province: string;
}

export interface CaimexServerInput {
  feature: 'career_guidance' | 'skills_gap' | 'opportunity_match' | 'digital_tutor' | 'assignment_help' | 'cv_builder';
  prompt: string;
  skills: string[];
  interests?: string[];
  province?: string;
  educationLevel?: string;
  groundedCourses: GroundedCourseRef[];
  groundedOpportunities: GroundedOpportunityRef[];
}

export interface CaimexServerOutput {
  reply: string;
  recommendedCourseIds: string[];
  recommendedOpportunityIds: string[];
  mode: 'caimex_live' | 'grounded_local_fallback';
  requiresPartnerCredentials: boolean;
  disclaimer?: string;
  latencyMs: number;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkCaimexRateLimit(clientKey: string): { allowed: boolean; retryAfterSeconds: number } {
  const limit = Math.max(5, Number(process.env.CAIMEX_RATE_LIMIT_PER_MIN || 20));
  const now = Date.now();
  const existing = rateBuckets.get(clientKey);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(clientKey, { count: 1, resetAt: now + 60_000 });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (existing.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Scrubs emails, Zimbabwe/international phone numbers, and national IDs so student PII
 * is never transmitted unnecessarily to external AI APIs.
 */
export function minimizeStudentPii(text: string): string {
  return (text || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/(?:\+263|0)\s*7\d[\s-]?\d{3}[\s-]?\d{3,4}/g, '[REDACTED_PHONE]')
    .replace(/\b\d{2}-\d{6,7}\s*[A-Z]\s*\d{2}\b/gi, '[REDACTED_ID]')
    .trim();
}

function rankGroundedMatches(input: CaimexServerInput): {
  courses: GroundedCourseRef[];
  opportunities: GroundedOpportunityRef[];
} {
  const tokens = new Set(
    [...input.skills, ...(input.interests || []), input.prompt]
      .join(' ')
      .toLowerCase()
      .split(/[^a-z0-9+#]+/)
      .filter(w => w.length >= 2)
  );

  const scoredCourses = input.groundedCourses
    .map(c => {
      const hay = `${c.title} ${c.category || ''}`.toLowerCase();
      let score = 0;
      tokens.forEach(t => {
        if (hay.includes(t)) score += 2;
      });
      return { item: c, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(x => x.item);

  const scoredOpps = input.groundedOpportunities
    .map(o => {
      const hay = `${o.title} ${o.organisation} ${o.type} ${o.skills.join(' ')} ${o.province}`.toLowerCase();
      let score = 0;
      tokens.forEach(t => {
        if (hay.includes(t)) score += 2;
      });
      if (input.province && o.province.toLowerCase() === input.province.toLowerCase()) score += 1;
      if (o.province.toLowerCase() === 'national') score += 1;
      return { item: o, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(x => x.item);

  return { courses: scoredCourses, opportunities: scoredOpps };
}

function buildGroundedFallbackReply(
  input: CaimexServerInput,
  matchedCourses: GroundedCourseRef[],
  matchedOpps: GroundedOpportunityRef[]
): string {
  const skillsStr = input.skills.length > 0 ? input.skills.join(', ') : 'foundational digital literacy';
  const courseList =
    matchedCourses.length > 0
      ? matchedCourses.map(c => c.title).join('; ')
      : 'Digital Literacy & Computer Skills (YARIA Academy)';
  const oppList =
    matchedOpps.length > 0
      ? matchedOpps.map(o => `${o.title} (${o.organisation})`).join('; ')
      : 'No active matching opportunities are currently published in the registry';

  switch (input.feature) {
    case 'skills_gap': {
      const targetSkills = new Set(matchedOpps.flatMap(o => o.skills.map(s => s.trim())).filter(Boolean));
      const userLower = new Set(input.skills.map(s => s.toLowerCase()));
      const missing = Array.from(targetSkills).filter(s => !userLower.has(s.toLowerCase())).slice(0, 5);
      return `Skills Gap Analysis based on your current profile (${skillsStr}): ${
        missing.length > 0
          ? `To unlock the top verified YARIA opportunities, build practical proof in: ${missing.join(', ')}.`
          : 'Your current skills already align closely with published opportunities!'
      } Recommended YARIA Academy courses from our live catalog: ${courseList}.`;
    }
    case 'opportunity_match':
      return `Grounded Opportunity Matches retrieved directly from the YARIA database for your skills (${skillsStr}): ${oppList}. Strengthen your application with these academy pathways: ${courseList}.`;
    case 'cv_builder':
      return `YARIA Youth CV Summary Draft (${input.educationLevel || 'Youth Innovator'}, ${input.province || 'Zimbabwe'}): Motivated YARIA learner with verified skills in ${skillsStr}. Active in hands-on digital academy coursework (${courseList}) and community innovation challenges. Ready for internships, apprenticeships, and technical projects.`;
    case 'digital_tutor':
    case 'assignment_help':
      return `Digital Tutor Guidance for "${minimizeStudentPii(input.prompt).slice(0, 120)}": Break the problem into 3 clear steps — (1) define your inputs and expected output, (2) test a minimal prototype or pseudocode block, and (3) document your wiring/code logic so your School Patron or Mentor can verify your reasoning. Helpful academy modules: ${courseList}.`;
    case 'career_guidance':
    default:
      return `Personalized YARIA Pathway Recommendation: With your foundation in ${skillsStr}, we recommend focusing on these verified YARIA Digital Academy pathways: ${courseList}. Verified opportunities currently available in our registry: ${oppList}.`;
  }
}

export async function runCaimexAssistant(input: CaimexServerInput): Promise<CaimexServerOutput> {
  const started = Date.now();
  const safePrompt = minimizeStudentPii(input.prompt || '').slice(0, 1500);
  const { courses, opportunities } = rankGroundedMatches({ ...input, prompt: safePrompt });

  const apiKey = (process.env.CAIMEX_API_KEY || '').trim();
  const baseUrl = (process.env.CAIMEX_API_BASE_URL || '').trim();
  const model = (process.env.CAIMEX_MODEL || 'caimex-youth-advisor-v1').trim();

  const hasLiveConfig =
    Boolean(apiKey) &&
    apiKey !== 'your-caimex-api-key-here' &&
    Boolean(baseUrl) &&
    !baseUrl.includes('caimex.example');

  if (hasLiveConfig) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      const groundedContext = {
        feature: input.feature,
        anonymizedProfile: {
          skills: input.skills.slice(0, 15),
          interests: (input.interests || []).slice(0, 10),
          province: input.province || 'Zimbabwe',
          educationLevel: input.educationLevel || 'Student'
        },
        allowedCoursesOnly: courses,
        allowedOpportunitiesOnly: opportunities
      };

      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.35,
          max_tokens: 350,
          messages: [
            {
              role: 'system',
              content:
                'You are the YARIA CAIMEX Youth Advisor. Only recommend courses and opportunities explicitly provided in allowedCoursesOnly and allowedOpportunitiesOnly. Never invent courses, URLs, or opportunities. Keep output safe, constructive, and concise.'
            },
            {
              role: 'user',
              content: `${safePrompt}\n\nGrounded YARIA Registry Context:\n${JSON.stringify(groundedContext)}`
            }
          ]
        })
      });
      clearTimeout(timer);

      if (res.ok) {
        const json: any = await res.json();
        const text = String(json?.choices?.[0]?.message?.content || json?.reply || '').trim();
        if (text) {
          return {
            reply: text,
            recommendedCourseIds: courses.map(c => c.id),
            recommendedOpportunityIds: opportunities.map(o => o.id),
            mode: 'caimex_live',
            requiresPartnerCredentials: false,
            latencyMs: Date.now() - started
          };
        }
      }
    } catch (err) {
      console.warn('[CAIMEX] Live API request failed; falling back to grounded local matcher:', (err as Error)?.message);
    }
  }

  return {
    reply: buildGroundedFallbackReply({ ...input, prompt: safePrompt }, courses, opportunities),
    recommendedCourseIds: courses.map(c => c.id),
    recommendedOpportunityIds: opportunities.map(o => o.id),
    mode: 'grounded_local_fallback',
    requiresPartnerCredentials: !hasLiveConfig,
    disclaimer:
      'Grounded recommendations retrieved from live YARIA catalog. Configure CAIMEX_API_KEY and CAIMEX_API_BASE_URL on the server to enable upstream CAIMEX LLM generation.',
    latencyMs: Date.now() - started
  };
}
