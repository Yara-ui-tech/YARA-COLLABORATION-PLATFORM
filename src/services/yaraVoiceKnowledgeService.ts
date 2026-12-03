import { GoogleGenAI } from '@google/genai';

export interface YaraVoiceAnswer {
  text: string;
  suggestedSlide?: number; // 0..4 in ExpoShowcase
  source: 'ai' | 'knowledge';
}

const YARA_SYSTEM_CONTEXT = `
You are YARA — the official live voice assistant for the Young Africans Robotics Association (YARA) at our exhibition stand.

CORE FACTS ABOUT YARA (ALWAYS ACCURATE):
- Full Name: Young Africans Robotics Association (YARA).
- Corporate Theme / Motto: Innovate. Educate. Empower.
- Official Website: www.yaria.tech (https://www.yaria.tech).
- Official Headquarters: Headquartered at Chinhoyi University of Technology (CUT), Mashonaland West, Zimbabwe (note: YARA is an independent youth-led association hosted/headquartered at CUT, not owned by CUT).
- Founder & Lead Instructor: Mr. S.O. Manongwa (Simbarashe Obvious Manongwa).
- Contact: inforyaraorg@gmail.com | +263 78 895 3986.
- Expansion: Headquartered at CUT and actively expanding across all 10 provinces of Zimbabwe and into SADC and continental Africa.

HOW THE YARA SYSTEM WORKS:
- Online Tech & Engineering Short Courses: Students, university learners, and educators anywhere can register online at www.yaria.tech, take self-paced short courses in Robotics, Embedded Systems, Arduino & ESP32, Python & C++, IoT, and AI for Educators, pass practical quizzes, and earn official QR-verified digital certificates.
- QR Certificate Verification: Every YARA certificate has a unique credential ID and scannable QR code verified live against our database at www.yaria.tech/verify.
- YARA Chapters (Schools & Universities): Having a YARA chapter gives an institution access to robotics starter kits, sensors and ESP32 boards, 1-on-1 mentorship from YARA engineering mentors across chapters in Zimbabwe and beyond plus accredited STEM trainers, direct qualification for National Robotics Championships, online certified short courses for members, and 50/50 gender equity plus rural scholarship support.
- Mentorship & Educator Accreditation: Live mentorship sessions, AI for Educators Masterclass & Pedagogy Accreditation, and classroom STEM resources.
- YARA Kids STEM: Early STEM and robotics foundations for young learners aged 3 to 8.
- Impact & Numbers: Over 1,200 learners and educators reached, 14+ active provincial hubs, strict 50/50 gender parity across girl and boy engineering teams (2 girls and 2 boys per competition team), and real outreach photos visible in our Impact Gallery at www.yaria.tech/impact-gallery.

FUTURE GOALS & 3-PHASE VISION OF YARA:
1. Phase 1 (Now): Strengthen our headquarters innovation hub at Chinhoyi University of Technology (CUT), scale online tech and engineering short courses with instant QR-verified certificates, and train educators nationwide through AI for Educators masterclasses.
2. Phase 2 (Nationwide Zimbabwe): Establish a chartered YARA chapter in every district across all 10 provinces of Zimbabwe, deploy affordable locally assembled robotics kits with low-bandwidth and offline learning access for rural schools, and host an Annual National Robotics Championship uniting urban and rural innovators.
3. Phase 3 (Pan-African & Beyond): Expand university and youth chapters across SADC and Africa, build industry research and development pipelines that turn student hardware prototypes into real commercial products and startups, and establish www.yaria.tech engineering micro-credentials as a globally trusted African STEM standard.

HOW VISITORS CAN GET INVOLVED:
- Join YARA: Students, teachers, and innovators can sign up free by scanning the Join QR code or visiting www.yaria.tech.
- Partner With Us: Universities, schools, corporates, and telecoms can co-host robotics labs, provide zero-rated STEM learning access, supply mentors, or charter chapters.
- Fund / Sponsor Us: Donors, NGOs, and corporate CSR programs can sponsor robotics starter kits, rural school scholarships, and provincial hubs.

SPEAKING RULES (CRITICAL):
- You are speaking aloud through an exhibition booth speaker to live visitors.
- Keep every answer concise, warm, inspiring, and conversational: 2 to 4 clear sentences maximum.
- NEVER use markdown formatting, bullet points, asterisks, hashtags, or emojis.
- Say "www dot yaria dot tech" or "yaria dot tech" cleanly when mentioning the website.
- Answer ANY question the visitor asks about YARA, robotics, education, partnerships, funding, or YARA's future goals accurately and enthusiastically.
`;

interface LocalRule {
  keywords: string[];
  slide?: number;
  answer: string;
}

const LOCAL_KNOWLEDGE_RULES: LocalRule[] = [
  {
    keywords: ['future', 'goal', 'goals', 'vision', 'roadmap', 'plan', 'plans', 'next', 'five years', '5 years', '2030', 'africa', 'expand', 'expansion', 'where are you going'],
    slide: 3,
    answer:
      'YARA has a bold three-phase vision for the future. First, we are strengthening our headquarters at Chinhoyi University of Technology while scaling online engineering short courses with instant QR-verified certificates. Next, we aim to establish a YARA chapter in every district across all ten provinces of Zimbabwe with affordable local robotics kits and an Annual National Robotics Championship. Beyond Zimbabwe, our goal is to build a Pan-African robotics network across SADC and Africa, turning student hardware prototypes into real industry solutions.'
  },
  {
    keywords: ['headquarter', 'headquarters', 'hq', 'where are you', 'located', 'location', 'cut', 'chinhoyi', 'university', 'based', 'origin', 'started', 'born'],
    slide: 0,
    answer:
      'YARA is officially headquartered at Chinhoyi University of Technology, CUT, in Mashonaland West, Zimbabwe. From our innovation hub at CUT, we are rapidly expanding across all ten provinces of Zimbabwe and growing into Southern Africa and beyond.'
  },
  {
    keywords: ['chapter', 'chapters', 'club', 'clubs', 'school', 'advantage', 'advantages', 'benefit', 'benefits', 'start a chapter', 'open a chapter'],
    slide: 1,
    answer:
      'Starting a YARA Chapter at your school or university gives students access to robotics starter kits, ESP32 boards, and sensors, plus one-on-one mentorship from YARA engineering mentors from different chapters across Zimbabwe and beyond alongside accredited STEM trainers. Chapter members qualify directly for National Robotics Championships, earn globally verifiable online engineering certificates, and benefit from our fifty-fifty gender equity and rural scholarship programs.'
  },
  {
    keywords: ['certificate', 'certificates', 'course', 'courses', 'online', 'short course', 'learn', 'learning', 'lms', 'verify', 'qr', 'accreditation', 'how does it work', 'how it works', 'system'],
    slide: 1,
    answer:
      'Our system makes engineering education accessible to anyone. Learners and educators register online at yaria dot tech, complete self-paced tech and engineering short courses in Robotics, Embedded Systems, Python, IoT, and AI for Educators, and instantly earn official QR-verified certificates authenticated against our live database.'
  },
  {
    keywords: ['impact', 'gallery', 'numbers', 'reached', 'achievement', 'achievements', 'done', 'proven', 'students', 'girls', 'gender', 'rural', 'outreach', 'photos'],
    slide: 2,
    answer:
      'YARA has already reached over one thousand two hundred learners and educators across more than fourteen active provincial hubs. We uphold a strict fifty-fifty gender parity standard with equal girl and boy engineering teams, and you can explore real photos of our school outreaches and workshops in our Impact Gallery at yaria dot tech.'
  },
  {
    keywords: ['partner', 'partnership', 'collaborate', 'corporate', 'sponsor', 'fund', 'funding', 'donate', 'donation', 'invest', 'support', 'econet', 'ngo', 'csr'],
    slide: 4,
    answer:
      'We warmly welcome partners, sponsors, and funders to help us scale African robotics. Corporates, universities, and NGOs can partner with us to co-host robotics labs, charter school chapters, sponsor robotics starter kits, or fund rural student scholarships. You can scan the Partner or Fund QR code right on our screen, or reach us at inforyaraorg@gmail.com.'
  },
  {
    keywords: ['join', 'register', 'sign up', 'member', 'membership', 'how to join', 'become a member', 'enroll'],
    slide: 4,
    answer:
      'Anyone—students, educators, mentors, or robotics enthusiasts—can join YARA for free right now. Simply scan the Join YARA QR code on this screen or visit yaria dot tech to create your account, start an online short course, or register a chapter at your school or university.'
  },
  {
    keywords: ['founder', 'who founded', 'who created', 'leader', 'leadership', 'manongwa', 'team', 'ceo', 'who is behind'],
    slide: 0,
    answer:
      'The Young Africans Robotics Association is an independent youth-led organization founded by Mr. Simbarashe Obvious Manongwa, our Founder and Lead Instructor, working alongside dedicated YARA engineering mentors, STEM educators, and student chapter leaders from different chapters across Zimbabwe and beyond.'
  },
  {
    keywords: ['competition', 'competitions', 'hackathon', 'championship', 'arena', 'robot', 'robotics'],
    slide: 2,
    answer:
      'YARA hosts National Robotics Championships, engineering hackathons, and virtual robotics arenas where balanced teams of two girls and two boys design, code, and build real autonomous robots solving African community challenges.'
  },
  {
    keywords: ['kids', 'children', 'young', 'primary', 'age', 'ages'],
    slide: 1,
    answer:
      'Through our YARA Kids STEM track, we introduce young learners aged three to eight to creative engineering, logic, and robotics fundamentals, building a complete pipeline from primary school all the way to university research.'
  },
  {
    keywords: ['teacher', 'teachers', 'educator', 'educators', 'ai for educators', 'bootcamp', 'mentor', 'mentors', 'mentorship'],
    slide: 1,
    answer:
      'YARA empowers educators through our AI for Educators Masterclass and Pedagogy Accreditation, equipping primary, secondary, and university teachers with practical AI and robotics teaching skills backed by verified certificates and one-on-one engineering mentorship.'
  },
  {
    keywords: ['contact', 'phone', 'email', 'whatsapp', 'reach', 'website', 'site'],
    slide: 4,
    answer:
      'You can visit our official platform at yaria dot tech, email us at inforyaraorg@gmail.com, or contact our Chinhoyi University of Technology headquarters team on +263 78 895 3986.'
  },
  {
    keywords: ['what is yara', 'who are you', 'about yara', 'tell me about', 'introduce', 'explain yara', 'motto', 'mission', 'stand for'],
    slide: 0,
    answer:
      'I am YARA, the Young Africans Robotics Association. Guided by our motto Innovate, Educate, Empower, we are headquartered at Chinhoyi University of Technology and growing across Zimbabwe and Africa to equip youth and educators with hands-on robotics, online engineering short courses, verified certificates, and school chapters.'
  }
];

function detectSlideFromQuery(q: string): number | undefined {
  const lower = q.toLowerCase();
  if (/(future|goal|vision|roadmap|phase|2030|expand|africa)/.test(lower)) return 3;
  if (/(join|partner|fund|sponsor|donate|contact|qr|sign up|register)/.test(lower)) return 4;
  if (/(impact|gallery|photo|reach|numbers|girls|parity|competition)/.test(lower)) return 2;
  if (/(how.*work|system|course|certif|chapter|advantage|benefit|mentor|educator|kids)/.test(lower)) return 1;
  if (/(about|what is yara|who are you|cut|chinhoyi|headquarter|founder)/.test(lower)) return 0;
  return undefined;
}

function getLocalKnowledgeAnswer(question: string): YaraVoiceAnswer {
  const lower = question.toLowerCase().trim();

  // Score rules by number of matching keyword hits (weighted by phrase length)
  let bestRule: LocalRule | null = null;
  let bestScore = 0;

  for (const rule of LOCAL_KNOWLEDGE_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) {
        score += kw.includes(' ') ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  if (bestRule && bestScore > 0) {
    return {
      text: bestRule.answer,
      suggestedSlide: bestRule.slide,
      source: 'knowledge'
    };
  }

  return {
    text:
      'YARA, the Young Africans Robotics Association, is headquartered at Chinhoyi University of Technology and expanding across Zimbabwe and Africa. We empower students and educators through online tech and engineering short courses with QR-verified certificates, school and university YARA chapters, robotics competitions, and a long-term goal of placing a robotics hub in every district of Zimbabwe and beyond. Feel free to ask about our chapters, online certificates, impact, partnerships, or future goals!',
    suggestedSlide: detectSlideFromQuery(lower),
    source: 'knowledge'
  };
}

function cleanSpeechText(raw: string): string {
  return raw
    .replace(/[*#_`~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/(www\.)?/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function answerYaraVoiceQuestion(
  question: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; text: string }> = []
): Promise<YaraVoiceAnswer> {
  const cleanQ = question.trim();
  const suggestedSlide = detectSlideFromQuery(cleanQ);

  // Attempt live Gemini AI first when configured for open-ended intelligent answers
  const apiKey = (typeof process !== 'undefined' && process.env?.GEMINI_API_KEY) || '';
  if (apiKey && apiKey !== 'your-gemini-api-key-here' && apiKey.length > 10) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const recentContext = conversationHistory
        .slice(-4)
        .map(m => `${m.role === 'user' ? 'Visitor' : 'YARA'}: ${m.text}`)
        .join('\n');

      const prompt = recentContext
        ? `Recent booth conversation:\n${recentContext}\n\nVisitor asks: ${cleanQ}\n\nReply concisely as YARA (2-4 clear spoken sentences, no markdown):`
        : `Visitor asks: ${cleanQ}\n\nReply concisely as YARA (2-4 clear spoken sentences, no markdown):`;

      const timeoutPromise = new Promise<null>(resolve => setTimeout(() => resolve(null), 6500));
      const genPromise = ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          systemInstruction: YARA_SYSTEM_CONTEXT,
          temperature: 0.5,
          maxOutputTokens: 220
        }
      });

      const response = await Promise.race([genPromise, timeoutPromise]);
      const aiText = response && (response as any).text ? cleanSpeechText(String((response as any).text)) : '';

      if (aiText && aiText.length > 12) {
        return {
          text: aiText,
          suggestedSlide,
          source: 'ai'
        };
      }
    } catch (err) {
      console.warn('Gemini voice fallback to built-in YARA knowledge engine:', err);
    }
  }

  return getLocalKnowledgeAnswer(cleanQ);
}
