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
- Ownership & Headquarters: YARA is an INDEPENDENT youth-led organization headquartered at Chinhoyi University of Technology (CUT), Mashonaland West, Zimbabwe. CUT is NOT the owner of YARA.
- Founder & Lead Instructor: Mr. S.O. Manongwa (Simbarashe Obvious Manongwa).
- Mentors: YARA engineering mentors, innovators, and accredited STEM trainers come from DIFFERENT YARA chapters across Zimbabwe and beyond (not from CUT only).
- Contact: inforyaraorg@gmail.com | +263 78 895 3986.
- Expansion: Headquartered at CUT and actively expanding across all 10 provinces of Zimbabwe and into SADC and continental Africa.

HOW THE YARA SYSTEM WORKS:
- Online Tech & Engineering Short Courses: Students, university learners, and educators anywhere can register online at www.yaria.tech, take self-paced short courses in Robotics, Embedded Systems, Arduino & ESP32, Python & C++, IoT, and AI for Educators, pass practical quizzes, and earn official QR-verified digital certificates.
- QR Certificate Verification: Every YARA certificate has a unique credential ID and scannable QR code verified live against our database at www.yaria.tech/verify.
- YARA Chapters (Schools & Universities): Having a YARA chapter gives an institution access to robotics starter kits, sensors and ESP32 boards, 1-on-1 mentorship from YARA engineering mentors across chapters in Zimbabwe and beyond plus accredited STEM trainers, direct qualification for National Robotics Championships, online certified short courses for members, and 50/50 gender equity plus rural scholarship support.
- Mentorship & Educator Accreditation: Live mentorship sessions, AI for Educators Masterclass & Pedagogy Accreditation, and classroom STEM resources.
- YARA Kids STEM: Early STEM and robotics foundations for young learners aged 3 to 8.
- Membership ID Cards: Every registered full YARA member receives an official 2-year Digital Membership ID Card by uploading a clear, professional, passport-sized photo in their profile. Members who want a printed physical Membership ID Card can visit the YARA Office and pay 5 US dollars; the physical ID card is valid for 2 years.
- Impact & Inclusion: Growing chapter network across Zimbabwe's provinces and SADC, rural school digital hubs for students without smartphones, strict 50/50 gender parity across girl and boy engineering teams (2 girls and 2 boys per competition team), and real outreach photos visible in our Impact Gallery at www.yaria.tech/impact-gallery.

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
- Say "yaria dot tech" cleanly when mentioning the website.
- Answer ANY question the visitor asks directly and accurately.
`;

interface IntentRule {
  id: string;
  slide?: number;
  strongPatterns: RegExp[];
  weakPatterns?: RegExp[];
  answer: string;
  shortAnswer?: string;
}

const INTENT_RULES: IntentRule[] = [
  {
    id: 'who_owns_yara',
    slide: 0,
    strongPatterns: [
      /\bwho\s+owns?\s+yara\b/i,
      /\bdoes\s+cut\s+own\b/i,
      /\bowned\s+by\s+(?:cut|chinhoyi)\b/i,
      /\bowner(?:ship)?\s+of\s+yara\b/i,
      /\bbelong(?:s)?\s+to\s+(?:cut|chinhoyi)\b/i,
      /\bis\s+yara\s+(?:part\s+of|owned\s+by)\s+(?:cut|chinhoyi)\b/i
    ],
    answer:
      'YARA is an independent, youth-led robotics organization founded by Mr. Simbarashe Obvious Manongwa. While our headquarters are hosted at Chinhoyi University of Technology, CUT does not own YARA—our mentors, educators, and chapters operate independently across Zimbabwe and beyond.'
  },
  {
    id: 'founder_leadership',
    slide: 0,
    strongPatterns: [
      /\bwho\s+(?:founded|created|started|built|made|runs|leads)\s+yara\b/i,
      /\bwho\s+is\s+(?:the\s+)?(?:founder|ceo|president|leader|director|chairman)\b/i,
      /\bfounder\b/i,
      /\bmanongwa\b/i,
      /\bsimbarashe\b/i,
      /\bleadership\b/i,
      /\bwho\s+is\s+behind\s+yara\b/i
    ],
    answer:
      'The Young Africans Robotics Association was founded by Mr. Simbarashe Obvious Manongwa, our Founder and Lead Instructor. He leads YARA alongside dedicated engineering mentors, STEM educators, and student chapter leaders from different YARA chapters across Zimbabwe and beyond.'
  },
  {
    id: 'future_goals',
    slide: 3,
    strongPatterns: [
      /\bfuture\b/i,
      /\bgoals?\b/i,
      /\bvision\b/i,
      /\broadmap\b/i,
      /\blong[\s-]term\b/i,
      /\b(?:5|five|10|ten)\s+years?\b/i,
      /\b2030\b/i,
      /\bwhat(?:'s|\s+is)\s+next\b/i,
      /\bplans?\s+for\b/i,
      /\bwhere\s+(?:do\s+you\s+see|is\s+yara\s+going|are\s+you\s+headed)\b/i,
      /\bpan[\s-]african\b/i,
      /\bexpand(?:ing)?\s+(?:to|across|into)\b/i
    ],
    weakPatterns: [/\bplan\b/i, /\bplans\b/i, /\bexpansion\b/i, /\baim\b/i, /\btarget\b/i],
    shortAnswer:
      'Our future goal is to place a YARA chapter in every district across all ten provinces of Zimbabwe with affordable local robotics kits, host an Annual National Robotics Championship, and grow into a Pan-African robotics network connecting student hardware prototypes to industry.',
    answer:
      'YARA has a bold three-phase vision for the future. Right now we are scaling our online engineering short courses with instant QR-verified certificates and training educators nationwide. Next, we aim to establish a YARA chapter in every district across all ten provinces of Zimbabwe with affordable local robotics kits and an Annual National Robotics Championship. Beyond Zimbabwe, our goal is to build a Pan-African robotics network across SADC and Africa that turns student hardware prototypes into real industry solutions.'
  },
  {
    id: 'chapter_advantages',
    slide: 1,
    strongPatterns: [
      /\badvantages?\s+of\b.*\bchapter\b/i,
      /\bbenefits?\s+of\b.*\bchapter\b/i,
      /\bwhy\s+(?:start|open|have|join)\s+a\s+(?:yara\s+)?chapter\b/i,
      /\bhow\s+(?:do\s+i|to|can\s+we)\s+(?:start|open|register|launch|create)\s+a\s+(?:yara\s+)?chapter\b/i,
      /\byara\s+chapters?\b/i,
      /\bschool\s+chapters?\b/i,
      /\buniversity\s+chapters?\b/i
    ],
    weakPatterns: [/\bchapters?\b/i, /\bclubs?\b/i, /\bcharter\b/i],
    shortAnswer:
      'Having a YARA chapter gives a school or university access to robotics starter kits, one-on-one mentorship from YARA engineering mentors across Zimbabwe and beyond, National Robotics Championship entry, and verified online certificates.',
    answer:
      'Having a YARA Chapter at your school or university gives members access to robotics starter kits, sensors, and ESP32 boards, plus one-on-one mentorship from YARA engineering mentors across different chapters in Zimbabwe and beyond alongside accredited STEM trainers. Chapter members qualify directly for National Robotics Championships, earn globally verifiable online tech certificates, and receive fifty-fifty gender equity and rural scholarship support.'
  },
  {
    id: 'mentors_mentorship',
    slide: 1,
    strongPatterns: [
      /\bmentors?\b/i,
      /\bmentorship\b/i,
      /\bcoaching\b/i,
      /\bbecome\s+a\s+mentor\b/i,
      /\bwho\s+are\s+(?:the|your)\s+mentors\b/i,
      /\btrainers?\b/i
    ],
    answer:
      'YARA mentors are skilled engineers, robotics innovators, and accredited STEM trainers from different YARA chapters across Zimbabwe and beyond, not from one university alone. Through our platform at yaria dot tech, learners can book one-on-one mentorship sessions, attend live workshops, and review their mentors in real time.'
  },
  {
    id: 'online_certificates',
    slide: 1,
    strongPatterns: [
      /\bcertificates?\b/i,
      /\bcertification\b/i,
      /\baccreditation\b/i,
      /\bverify\b/i,
      /\bverification\b/i,
      /\bcredential\b/i,
      /\bqr\s*code\b/i,
      /\bearn\s+(?:a\s+)?cert/i
    ],
    shortAnswer:
      'Anyone can earn official QR-verified YARA certificates online at yaria dot tech by completing our engineering short courses, and every certificate is verified live against our database.',
    answer:
      'Learners, university students, and educators anywhere can earn official YARA certificates online by completing our tech and engineering short courses on yaria dot tech. Every certificate has a unique credential ID and a scannable QR code verified directly against our live database at yaria dot tech slash verify, so employers and schools can trust it instantly.'
  },
  {
    id: 'courses_academy',
    slide: 1,
    strongPatterns: [
      /\bshort\s+courses?\b/i,
      /\bonline\s+courses?\b/i,
      /\bwhat\s+(?:courses?|programs?|skills?)\s+(?:do\s+you|are)\b/i,
      /\bwhat\s+(?:do\s+you|can\s+i)\s+(?:teach|learn|study)\b/i,
      /\bcurriculum\b/i,
      /\bsyllabus\b/i,
      /\bacademy\b/i,
      /\blms\b/i
    ],
    weakPatterns: [/\bcourses?\b/i, /\bpython\b/i, /\bembedded\b/i, /\biot\b/i, /\bcoding\b/i, /\bprogramming\b/i],
    shortAnswer:
      'Our online academy at yaria dot tech offers self-paced tech and engineering short courses in Robotics, Embedded Systems, Arduino, ESP32, Python, IoT, and AI for Educators.',
    answer:
      'Through the YARA Online Academy at yaria dot tech, learners can take self-paced tech and engineering short courses in Robotics, Embedded Systems with Arduino and ESP32, Python and C++ programming, Internet of Things, and AI for Educators. After completing the practical lessons and quizzes, you earn an official QR-verified YARA certificate.'
  },
  {
    id: 'how_system_works',
    slide: 1,
    strongPatterns: [
      /\bhow\s+does\s+(?:your|the|this)?\s*(?:system|platform|website|app|yara)\s+work\b/i,
      /\bhow\s+(?:it|yara)\s+works\b/i,
      /\bexplain\s+(?:how\s+)?(?:the|your)\s+system\b/i,
      /\bhow\s+do\s+i\s+use\s+(?:the\s+)?(?:system|platform)\b/i
    ],
    answer:
      'The YARA system works in three simple steps. First, students, educators, or innovators sign up online at yaria dot tech. Second, they take our self-paced online tech and engineering short courses, join a local YARA chapter, and connect with mentors from chapters across Zimbabwe and beyond. Third, they complete practical builds and quizzes to earn official QR-verified certificates and compete in national robotics championships.'
  },
  {
    id: 'impact_gallery',
    slide: 2,
    strongPatterns: [
      /\bimpact\b/i,
      /\bgallery\b/i,
      /\bhow\s+many\s+(?:students|learners|people|schools|hubs|teachers)\b/i,
      /\bwhat\s+have\s+you\s+(?:done|achieved|accomplished)\b/i,
      /\bachievements?\b/i,
      /\btrack\s+record\b/i,
      /\boutreach\b/i,
      /\bphotos?\b/i,
      /\bpictures?\b/i
    ],
    answer:
      'YARA has already reached over one thousand two hundred learners and educators across more than fourteen active provincial hubs in Zimbabwe. We maintain a strict fifty-fifty gender parity standard with equal girl and boy engineering teams, and visitors can view real photos of our school outreaches and robotics builds in our Impact Gallery at yaria dot tech slash impact dash gallery.'
  },
  {
    id: 'gender_rural_equity',
    slide: 2,
    strongPatterns: [
      /\bgender\b/i,
      /\bgirls?\b/i,
      /\bwomen\b/i,
      /\bfemale\b/i,
      /\b50[\s/-]*50\b/i,
      /\bfifty[\s-]*fifty\b/i,
      /\bparity\b/i,
      /\brural\b/i,
      /\bunderserved\b/i,
      /\bscholarships?\b/i,
      /\boffline\b/i,
      /\blow[\s-]bandwidth\b/i,
      /\bno\s+internet\b/i,
      /\bequity\b/i,
      /\binclusion\b/i
    ],
    answer:
      'Inclusion is at the heart of YARA. Every competition team follows our strict fifty-fifty gender parity rule with two girls and two boys, and we provide rural school scholarships, free equity access, and low-bandwidth robotics learning resources so students in remote communities are never left behind.'
  },
  {
    id: 'fund_sponsor_donate',
    slide: 4,
    strongPatterns: [
      /\bfund(?:ing)?\b/i,
      /\bsponsor(?:ship|s)?\b/i,
      /\bdonat(?:e|ion|ions)\b/i,
      /\binvest(?:ment|or|ors)?\b/i,
      /\bgrant(?:s)?\b/i,
      /\bcsr\b/i,
      /\bsupport\s+(?:yara|you|financially)\b/i,
      /\bhelp\s+fund\b/i
    ],
    answer:
      'Donors, corporate CSR programs, and NGOs can fund robotics starter kits, rural school scholarships, and provincial innovation hubs directly through YARA. Simply scan the Fund and Sponsor QR code on Slide 5, visit yaria dot tech slash donate, or email inforyaraorg@gmail.com to sponsor a chapter or kit.'
  },
  {
    id: 'partner_collaborate',
    slide: 4,
    strongPatterns: [
      /\bpartner(?:ship|ships|s)?\b/i,
      /\bcollaborat(?:e|ion)\b/i,
      /\bwork\s+with\s+(?:yara|you)\b/i,
      /\bcorporate\b/i,
      /\btelecom\b/i,
      /\bzero[\s-]rated\b/i,
      /\bmou\b/i
    ],
    answer:
      'Universities, schools, corporates, and telecoms can partner with YARA to co-host robotics labs, charter school chapters, connect industry mentors, or support zero-rated rural STEM access. You can scan the Partner With Us QR code on our screen or reach our executive team at inforyaraorg@gmail.com.'
  },
  {
    id: 'how_to_join_cost',
    slide: 4,
    strongPatterns: [
      /\bhow\s+(?:do\s+i|to|can\s+i|can\s+we)\s+(?:join|register|sign\s+up|enroll|apply)\b/i,
      /\bjoin\s+yara\b/i,
      /\bsign\s+up\b/i,
      /\bmembership\b/i,
      /\bwho\s+can\s+join\b/i,
      /\bhow\s+much\b/i,
      /\bis\s+it\s+free\b/i,
      /\bcost\b/i,
      /\bfees?\b/i,
      /\bpric(?:e|ing)\b/i
    ],
    weakPatterns: [/\bjoin\b/i, /\bregister\b/i, /\bfree\b/i],
    shortAnswer:
      'Students, educators, mentors, and innovators can join YARA for free right now by scanning the Join QR code or visiting yaria dot tech.',
    answer:
      'Anyone—primary or high school students, university learners, teachers, mentors, or robotics enthusiasts—can join YARA for free right now. Simply scan the Join YARA QR code on this screen or visit yaria dot tech to create your account, start an online short course, or charter a chapter.'
  },
  {
    id: 'headquarters_location',
    slide: 0,
    strongPatterns: [
      /\bheadquarters?\b/i,
      /\bhq\b/i,
      /\bwhere\s+(?:are\s+you|is\s+yara)\s*(?:located|based|from|headquartered)?\b/i,
      /\blocation\b/i,
      /\baddress\b/i,
      /\bchinhoyi\b/i,
      /\bcut\b/i,
      /\bwhich\s+(?:city|town|province|country|university)\b/i
    ],
    answer:
      'YARA is headquartered at Chinhoyi University of Technology in Mashonaland West, Zimbabwe, operating as an independent youth-led association. From our headquarters, we are expanding across all ten provinces of Zimbabwe and growing into Southern Africa and beyond.'
  },
  {
    id: 'hardware_kits_shop',
    slide: 1,
    strongPatterns: [
      /\brobotics?\s+kits?\b/i,
      /\bstarter\s+kits?\b/i,
      /\bhardware\b/i,
      /\bshop\b/i,
      /\bstore\b/i,
      /\bbuy\b/i,
      /\barduino\b/i,
      /\besp\s*32\b/i,
      /\bsensors?\b/i,
      /\bmicrocontrollers?\b/i,
      /\bcomponents?\b/i
    ],
    answer:
      'YARA provides affordable robotics starter kits, ESP32 and Arduino boards, sensors, and hands-on hardware components through our Hardware Shop at yaria dot tech slash shop. We also mobilize sponsors to donate starter kits to rural and underserved school chapters.'
  },
  {
    id: 'competitions_arena',
    slide: 2,
    strongPatterns: [
      /\bcompetitions?\b/i,
      /\bhackathons?\b/i,
      /\bchampionships?\b/i,
      /\bvirtual\s+arena\b/i,
      /\barena\b/i,
      /\btournaments?\b/i,
      /\bcompete\b/i
    ],
    answer:
      'YARA organizes National Robotics Championships, engineering hackathons, and Virtual Arena challenges across Zimbabwe. Balanced teams of two girls and two boys design, program, and test real autonomous robots built to solve African community challenges.'
  },
  {
    id: 'educators_teachers',
    slide: 1,
    strongPatterns: [
      /\bteachers?\b/i,
      /\beducators?\b/i,
      /\bai\s+for\s+educators\b/i,
      /\bbootcamp\b/i,
      /\bpedagogy\b/i,
      /\bclassroom\b/i
    ],
    answer:
      'YARA empowers teachers through our AI for Educators Masterclass and Pedagogy Accreditation. Primary, secondary, and university educators learn practical AI and robotics teaching methods and earn official QR-verified YARA certificates.'
  },
  {
    id: 'yara_kids',
    slide: 1,
    strongPatterns: [
      /\byara\s+kids\b/i,
      /\bkids?\b/i,
      /\bchildren\b/i,
      /\bages?\s*(?:3|three)\s*(?:to|-)\s*(?:8|eight)\b/i,
      /\becd\b/i,
      /\bkindergarten\b/i,
      /\byoung\s+learners?\b/i
    ],
    answer:
      'Through our YARA Kids STEM program, we introduce young children aged three to eight to playful robotics, logic, and creative engineering foundations—building an innovation pipeline from early childhood all the way to university research.'
  },
  {
    id: 'membership_id_card',
    slide: 4,
    strongPatterns: [
      /\bid\s+card\b/i,
      /\bmembership\s+card\b/i,
      /\bmember\s+card\b/i,
      /\bphysical\s+(?:id|card)\b/i,
      /\bdigital\s+(?:id|card)\b/i,
      /\bpassport\s+photo\b/i
    ],
    answer:
      'Every registered full YARA member automatically gets a two-year Digital Membership ID Card in their profile once they upload a clear, professional, passport-sized photo. To collect a printed physical YARA Membership ID Card, simply visit the YARA office and pay five US dollars—it is valid for two full years.'
  },
  {
    id: 'econet_expo',
    slide: 0,
    strongPatterns: [
      /\beconet\b/i,
      /\be[\s-]*novate\b/i,
      /\benovate\b/i,
      /\bhicc\b/i,
      /\brepresentative\s+tag\b/i,
      /\bdelegate\s+tag\b/i,
      /\byara\s+tag\b/i
    ],
    answer:
      'YARA is proudly showcasing African youth robotics and AI education at the Econet E-Novate Expo 2026. Visitors who register through our YARA link become full YARA members, receive an I Am Attending on Behalf of YARA tag right away plus their two-year Digital Member ID Card, and unlock their official Certificate of Representation starting on the 8th of December 2026.'
  },
  {
    id: 'contact_website',
    slide: 4,
    strongPatterns: [
      /\bcontact\b/i,
      /\bphone\b/i,
      /\bwhatsapp\b/i,
      /\bemail\b/i,
      /\bwebsite\b/i,
      /\bweb\s+address\b/i,
      /\burl\b/i,
      /\bcall\s+(?:you|yara)\b/i,
      /\bget\s+in\s+touch\b/i,
      /\breach\s+(?:you|yara)\b/i
    ],
    answer:
      'You can visit our official website at yaria dot tech, email us at inforyaraorg@gmail.com, or reach our team on phone and WhatsApp at +263 78 895 3986.'
  },
  {
    id: 'what_is_yara',
    slide: 0,
    strongPatterns: [
      /\bwhat\s+is\s+yara\b/i,
      /\bwhat\s+does\s+yara\s+stand\s+for\b/i,
      /\bmeaning\s+of\s+yara\b/i,
      /\bwho\s+are\s+you\b/i,
      /\bwhat\s+is\s+your\s+name\b/i,
      /\btell\s+me\s+about\s+(?:yara|yourself)\b/i,
      /\babout\s+yara\b/i,
      /\bintroduce\s+(?:yara|yourself)\b/i,
      /\bexplain\s+yara\b/i,
      /\bmotto\b/i,
      /\bmission\b/i,
      /\bwhat\s+do\s+you\s+do\b/i
    ],
    shortAnswer:
      'YARA is the Young Africans Robotics Association, guided by our motto Innovate, Educate, Empower—headquartered at Chinhoyi University of Technology and expanding across Zimbabwe and Africa.',
    answer:
      'I am YARA, the voice assistant for the Young Africans Robotics Association. Guided by our motto Innovate, Educate, Empower, we are an independent youth-led organization headquartered at Chinhoyi University of Technology and growing across Zimbabwe and Africa to equip students and educators with practical robotics, online engineering short courses, QR-verified certificates, and school chapters.'
  },
  {
    id: 'general_robotics_ai',
    slide: 1,
    strongPatterns: [
      /\bwhat\s+is\s+(?:a\s+)?robot(?:ics)?\b/i,
      /\bwhat\s+is\s+(?:ai|artificial\s+intelligence)\b/i,
      /\bwhy\s+(?:learn\s+)?(?:robotics|stem|ai|coding)\b/i
    ],
    answer:
      'Robotics combines mechanics, electronics, coding, and artificial intelligence to build smart machines that solve real-world problems—from precision agriculture and healthcare to clean energy. At YARA, we make sure young Africans are not just consumers of technology, but the engineers building Africa’s future.'
  },
  {
    id: 'greeting_smalltalk',
    strongPatterns: [
      /^\s*(?:how\s+are\s+you|how\s+is\s+it\s+going|good\s+morning|good\s+afternoon|good\s+evening|nice\s+to\s+meet\s+you|hello|hi|hey)\b/i
    ],
    answer:
      'I am doing great, thank you! Welcome to the Young Africans Robotics Association stand. Ask me anything about YARA, our online engineering courses, chapters, impact, or our future goals.'
  },
  {
    id: 'thanks_compliment',
    strongPatterns: [
      /\b(?:thank\s+you|thanks|awesome|amazing|brilliant|cool|impressive|well\s+done|good\s+job|nice\s+work)\b/i
    ],
    answer:
      'Thank you so much! Feel free to scan any QR code on the screen to join YARA, explore our Impact Gallery, or partner with us, and ask me anything else anytime.'
  }
];

function stripFillerWords(raw: string): string {
  return raw
    .replace(/^(?:hey|hi|hello|okay|ok|yo)\s+(?:yara|yaria|yahra|yaro|zara|sara|robot)[,.\s?!:-]*/i, '')
    .replace(/^(?:yara|robot)[,.\s?!:-]+/i, '')
    .trim();
}

function getLocalKnowledgeAnswer(rawQuestion: string): YaraVoiceAnswer {
  const q = stripFillerWords(rawQuestion) || rawQuestion.trim();

  const scored: Array<{ rule: IntentRule; score: number }> = [];

  for (const rule of INTENT_RULES) {
    let score = 0;
    for (const pat of rule.strongPatterns) {
      if (pat.test(q)) {
        score += 5;
      }
    }
    if (rule.weakPatterns) {
      for (const pat of rule.weakPatterns) {
        if (pat.test(q)) {
          score += 2;
        }
      }
    }
    if (score > 0) {
      scored.push({ rule, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    const top = scored[0];
    const second = scored[1];

    // If the visitor asked a genuine 2-part question (e.g. "What is YARA and what are your future goals?")
    // and both intents matched strongly with distinct topics, combine cleanly!
    const isCompoundQuestion = /\b(?:and|also|plus|as\s+well\s+as)\b/i.test(q);
    if (
      isCompoundQuestion &&
      second &&
      second.score >= 5 &&
      top.score >= 5 &&
      top.rule.id !== second.rule.id &&
      top.rule.id !== 'greeting_smalltalk' &&
      second.rule.id !== 'greeting_smalltalk' &&
      top.rule.id !== 'thanks_compliment' &&
      second.rule.id !== 'thanks_compliment'
    ) {
      const part1 = top.rule.shortAnswer || top.rule.answer;
      const part2 = second.rule.shortAnswer || second.rule.answer;
      return {
        text: `${part1} ${part2}`,
        suggestedSlide: top.rule.slide ?? second.rule.slide,
        source: 'knowledge'
      };
    }

    return {
      text: top.rule.answer,
      suggestedSlide: top.rule.slide,
      source: 'knowledge'
    };
  }

  return {
    text:
      'That is a great question! YARA is the Young Africans Robotics Association, an independent youth-led organization headquartered at Chinhoyi University of Technology and growing across Zimbabwe and Africa. We offer free membership, online tech and engineering short courses with QR-verified certificates, school and university chapters, and mentorship from YARA engineers across Zimbabwe and beyond. Ask me specifically about our future goals, chapters, courses, impact, or how to partner with us!',
    suggestedSlide: 0,
    source: 'knowledge'
  };
}

function cleanSpeechText(raw: string): string {
  return raw
    .replace(/[*#_`~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/(www\.)?/gi, '')
    .replace(/www\.yaria\.tech/gi, 'yaria dot tech')
    .replace(/\s+/g, ' ')
    .trim();
}

function getConfiguredGeminiKey(): string {
  try {
    const viteKey = (import.meta as any)?.env?.VITE_GEMINI_API_KEY;
    if (viteKey && viteKey !== 'your-gemini-api-key-here' && String(viteKey).length > 10) {
      return String(viteKey);
    }
  } catch {}
  try {
    const procKey = typeof process !== 'undefined' ? process.env?.GEMINI_API_KEY : '';
    if (procKey && procKey !== 'your-gemini-api-key-here' && String(procKey).length > 10) {
      return String(procKey);
    }
  } catch {}
  return '';
}

export async function answerYaraVoiceQuestion(
  question: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; text: string }> = []
): Promise<YaraVoiceAnswer> {
  const cleanQ = stripFillerWords(question) || question.trim();
  const localBest = getLocalKnowledgeAnswer(cleanQ);

  // Attempt live Gemini AI first when configured for open-ended intelligent answers
  const apiKey = getConfiguredGeminiKey();
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const recentContext = conversationHistory
        .slice(-4)
        .map(m => `${m.role === 'user' ? 'Visitor' : 'YARA'}: ${m.text}`)
        .join('\n');

      const prompt = recentContext
        ? `Recent booth conversation:\n${recentContext}\n\nVisitor asks: ${cleanQ}\n\nReply directly and accurately as YARA (2-4 clear spoken sentences, no markdown):`
        : `Visitor asks: ${cleanQ}\n\nReply directly and accurately as YARA (2-4 clear spoken sentences, no markdown):`;

      const timeoutPromise = new Promise<null>(resolve => setTimeout(() => resolve(null), 6500));
      const genPromise = ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          systemInstruction: YARA_SYSTEM_CONTEXT,
          temperature: 0.4,
          maxOutputTokens: 220
        }
      });

      const response = await Promise.race([genPromise, timeoutPromise]);
      const aiText = response && (response as any).text ? cleanSpeechText(String((response as any).text)) : '';

      if (aiText && aiText.length > 12) {
        return {
          text: aiText,
          suggestedSlide: localBest.suggestedSlide,
          source: 'ai'
        };
      }
    } catch (err) {
      console.warn('Gemini voice fallback to built-in YARA knowledge engine:', err);
    }
  }

  return localBest;
}
