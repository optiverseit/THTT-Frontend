import { getTeamInfo, TEAMS_DATA } from "../utils/teamDirectory";
import type {
  ChatMessage,
  KnowledgeDocument,
  SearchHit,
  SourceCitation,
  SourceType,
  SuggestedAction,
  UserBehaviorProfile,
} from "./types";
import { normalizeText, vectorDb } from "./vectorDb";

const MIN_CONFIDENCE_SCORE = 0.13;

const OFFICIAL_CONTACT = {
  phone: "+977-9851420882",
  landline: "01-5922697",
  email: "triphimalayatt@gmail.com",
  address: "Ward No. 9, Shambhu Marg, Road No. 04, Airport, Kathmandu, Nepal",
  website: "https://triphimalaya.com.np",
};

function isContactQuery(q: string): boolean {
  const norm = normalizeText(q);
  return /\b(contact|phone|number|mobile|landline|tel|email|mail|whatsapp|address|office|location|reach|call|team|department)\b/.test(
    norm
  );
}

function handleContactQuery(q: string): Omit<ChatMessage, "id" | "timestamp"> {
  const norm = normalizeText(q);

  // Check if user asked for a specific department's contact
  const deptKeywords: Array<[RegExp, string]> = [
    [/\b(air|flight|ticket|ticketing)\b/, "Air Ticketing Team"],
    [/\b(tour|holiday|package)\b/, "Tours & Holidays Team"],
    [/\b(trek|trekking|adventure|hiking)\b/, "Trekking & Adventure Team"],
    [/\b(hotel|resort|accommodation|room)\b/, "Hotel Booking Team"],
    [/\b(visa|work permit|permit|document|documentation)\b/, "Visa & Documentation Team"],
    [/\b(vehicle|car|jeep|hiace|bus|rental|regular route)\b/, "Vehicle Rental Team"],
    [/\b(insurance)\b/, "Travel Insurance Team"],
    [/\b(heli|helicopter)\b/, "Heli Services Team"],
    [/\b(account|billing|payment|invoice)\b/, "Accounts & Billing Team"],
  ];

  for (const [regex, deptKey] of deptKeywords) {
    if (regex.test(norm)) {
      const team = getTeamInfo(deptKey);
      return {
        role: "assistant",
        text:
          `**${team.name}** (${team.purpose})\n` +
          `• **Phone / WhatsApp**: +977-${team.phone}\n` +
          `• **Email**: ${team.email}\n\n` +
          `**Main Office**: ${OFFICIAL_CONTACT.address} | Landline: ${OFFICIAL_CONTACT.landline}`,
        sources: [{ title: "Contact Us — Trip Himalaya", category: "Contact", url: "/contact" }],
        showContactFallback: true,
        confidence: 100,
      };
    }
  }

  // Check if user asked for a specific field only (without asking general "contact")
  const asksGeneralContact = /\b(contact|all|details|info|information|reach|team|department)\b/.test(norm);
  if (!asksGeneralContact) {
    if (/\b(email|mail)\b/.test(norm)) {
      return {
        role: "assistant",
        text: `**Official Email**: ${OFFICIAL_CONTACT.email}`,
        sources: [{ title: "Contact Us — Trip Himalaya", category: "Contact", url: "/contact" }],
        confidence: 100,
      };
    }
    if (/\b(address|office|location|where)\b/.test(norm)) {
      return {
        role: "assistant",
        text: `**Head Office Address**: ${OFFICIAL_CONTACT.address}`,
        sources: [{ title: "Contact Us — Trip Himalaya", category: "Contact", url: "/contact" }],
        confidence: 100,
      };
    }
    if (/\b(whatsapp)\b/.test(norm)) {
      return {
        role: "assistant",
        text: `**24/7 WhatsApp**: ${OFFICIAL_CONTACT.phone}`,
        sources: [{ title: "Contact Us — Trip Himalaya", category: "Contact", url: "/contact" }],
        confidence: 100,
      };
    }
    if (/\b(phone|number|mobile|landline|tel|call)\b/.test(norm)) {
      return {
        role: "assistant",
        text:
          `**Phone / WhatsApp**: ${OFFICIAL_CONTACT.phone}\n` +
          `**Landline**: ${OFFICIAL_CONTACT.landline}`,
        sources: [{ title: "Contact Us — Trip Himalaya", category: "Contact", url: "/contact" }],
        confidence: 100,
      };
    }
  }

  // General contact query: return ALL contact information cleanly
  const uniqueTeams = Array.from(
    new Map(Object.values(TEAMS_DATA).map((t) => [t.name, t])).values()
  );
  const teamLines = uniqueTeams.map(
    (t) => `• **${t.name}**: +977-${t.phone} | ${t.email}`
  );

  return {
    role: "assistant",
    text:
      `**Trip Himalaya Tours & Travels — Contact Information**\n` +
      `• **Phone / WhatsApp**: ${OFFICIAL_CONTACT.phone}\n` +
      `• **Landline**: ${OFFICIAL_CONTACT.landline}\n` +
      `• **Official Email**: ${OFFICIAL_CONTACT.email}\n` +
      `• **Head Office**: ${OFFICIAL_CONTACT.address}\n` +
      `• **Website**: ${OFFICIAL_CONTACT.website}\n\n` +
      `**Department Contacts:**\n${teamLines.join("\n")}`,
    sources: [{ title: "Contact Us — Trip Himalaya", category: "Contact", url: "/contact" }],
    showContactFallback: true,
    confidence: 100,
  };
}

function stripNegatedClauses(q: string): string {
  return q
    .replace(/\bnot\s+(?!includ(?:e|ed|ing)\b)(?:asking\s+)?(?:about\s+)?[a-z0-9_-]+/gi, " ")
    .replace(/\binstead\s+of\s+[a-z0-9_-]+/gi, " ")
    .replace(/\bno\s+[a-z0-9_-]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const GENERIC_ASPECT_WORDS = new Set([
  "policy", "policies", "polic", "information", "info", "detail", "details", "detailed",
  "price", "prices", "cost", "fee", "fees", "rate", "rates", "duration", "durations", "days",
  "highlight", "highlights", "heighlight", "heighlights", "itinerary", "itineraries", "itenary", "itenaries",
  "roadmap", "schedule", "include", "included", "inclusions", "exclude", "excluded", "exclusions",
  "document", "documents", "requirement", "requirements", "faq", "faqs", "tier", "tiers", "pricing",
  "about", "tell", "show", "give", "provide", "asking", "want", "need", "know", "find", "book", "booking",
  "yes", "yeah", "yep", "sure", "okay", "please", "ahead",
  "they", "their", "them", "those", "ones", "name", "names",
  "what", "where", "when", "why", "who", "which", "whose", "whom", "how",
  "much", "many", "long", "far", "often", "soon", "early", "late",
  "safe", "safety", "expensive", "affordable", "comfortable", "comfort", "accessible",
  "difficult", "difficulty", "convenient", "popular", "crowded", "beautiful",
]);

function isAffirmativeReply(q: string): boolean {
  const norm = normalizeText(q);
  return /^(yes|yeah|yep|yup|sure|ok|okay|please|go ahead|yes please|tell me|show me|all of them|everything)$/.test(
    norm
  );
}

function extractSubjectTokens(q: string): string[] {
  return normalizeText(q)
    .split(" ")
    .filter((w) => w.length > 2 && !GENERIC_ASPECT_WORDS.has(w));
}
function isCompanyAboutQuery(q: string): boolean {
  const norm = normalizeText(q);
  const mentionsCompany =
    /\b(trip himalaya|thtt|about us|about company|your company|registration|pan|license|credentials)\b/.test(
      norm
    );
  if (!mentionsCompany) return false;
  // Only treat as company-about if no specific package/hotel/vehicle/visa/service item is also mentioned
  const companyAndFiller = new Set([
    "trip", "himalaya", "thtt", "tours", "tour", "travel", "travels", "pvt", "ltd",
    "about", "us", "company", "agency", "organization", "website", "your", "our", "what", "is", "are", "the",
    "can", "could", "would", "may", "please", "provide", "give", "share", "send", "explain", "describe",
    "tell", "me", "know", "want", "need", "like", "some", "more", "any", "for", "with", "you",
    "in", "detail", "detailed", "details", "full", "info", "information", "overview", "summary",
    "govt", "government", "registration", "pan", "number", "tourism", "license", "credentials", "of", "and",
  ]);
  const extraTokens = norm.split(" ").filter((w) => w.length > 2 && !companyAndFiller.has(w));
  return extraTokens.length === 0;
}

function handleCompanyAboutQuery(): Omit<ChatMessage, "id" | "timestamp"> {
  return {
    role: "assistant",
    text:
      `**Trip Himalaya Tours and Travels Pvt. Ltd.** (established October 22, 2024) is an authorized premier travel agency and Himalayan trekking operator headquartered at **${OFFICIAL_CONTACT.address}**.\n\n` +
      `We offer complete domestic and international travel solutions on **${OFFICIAL_CONTACT.website}**, including Tour & Holiday Packages, Himalayan Trekking, Adventure Activities, Air Ticketing, Hotel Booking, Vehicle Rental, Helicopter Services, International Visa Processing, Foreign Work Permits, Travel Insurance, and Documentation.\n\n` +
      `**Official Credentials & Contact:**\n` +
      `• **Govt. Reg No:** 354065/81/82 | **PAN/VAT:** 621233773 | **Tourism License:** 4584/082/83\n` +
      `• **Phone / WhatsApp:** ${OFFICIAL_CONTACT.phone} | **Landline:** ${OFFICIAL_CONTACT.landline}\n` +
      `• **Email:** ${OFFICIAL_CONTACT.email}`,
    sources: [{ title: "About Us — Trip Himalaya", category: "Company Overview", url: "/about" }],
    confidence: 100,
  };
}

function isAllServicesQuery(q: string): boolean {
  const norm = normalizeText(q);
  const words = norm.split(" ").filter(Boolean);
  const mentionsServices = /\b(service|services)\b/.test(norm);
  if (!mentionsServices) return false;
  const nonServiceSubjectWords = words.filter(
    (w) =>
      ![
        "hi", "hey", "hello", "namaste", "what", "which", "are", "is", "the", "all",
        "your", "you", "do", "offer", "provide", "give", "share", "have", "available",
        "list", "show", "tell", "me", "about", "can", "could", "would", "please",
        "know", "want", "need", "detail", "details", "info", "information", "overview",
        "summary", "full", "some", "more", "any", "for", "with",
        "service", "services", "thtt", "trip", "himalaya", "website", "in", "on", "of",
      ].includes(w)
  );
  return nonServiceSubjectWords.length === 0;
}

function handleAllServicesQuery(): Omit<ChatMessage, "id" | "timestamp"> {
  const serviceDocs = vectorDb.getDocsByType("service");
  const serviceNames =
    serviceDocs.length > 0
      ? serviceDocs.map((s) => `• **${s.title}**`).join("\n")
      : [
        "• **Air Ticketing** (Domestic & International Flights)",
        "• **Tours & Holiday Packages** (Domestic & International)",
        "• **Himalayan Trekking & Expeditions**",
        "• **Adventure Activities**",
        "• **Hotel Booking & Reservations**",
        "• **International Visa Services**",
        "• **Foreign Work Permit Services**",
        "• **Travel & Trekking Insurance**",
        "• **Vehicle Rental & Airport Transfers**",
        "• **Helicopter Tours & Charter Services**",
        "• **Travel & Legal Documentation**",
      ].join("\n");

  return {
    role: "assistant",
    text:
      `**Trip Himalaya — Complete Travel Services**\n\n` +
      `${serviceNames}\n\n` +
      `Ask me about **any specific service** above (for example, *"tell me about visa services"* or *"tell me about trekking"*) for detailed information, pricing, and booking steps.`,
    sources: [{ title: "All Services — Trip Himalaya", category: "Website Services", url: "/service" }],
    confidence: 100,
  };
}

function handleConversationalIntent(q: string): Omit<ChatMessage, "id" | "timestamp"> | null {
  const norm = normalizeText(q);

  if (
    /^(can i ask( you)?( something| a question)?|may i ask( you)?( something| a question)?|i have a question|can you help( me)?|help me|are you there|anybody there|hello\s+there)$/.test(
      norm
    )
  ) {
    return {
      role: "assistant",
      text:
        `Of course! Please go ahead and ask your question.\n\n` +
        `I can help you with **Trip Himalaya's tours, Himalayan treks, adventure activities, hotels, vehicle rentals, air tickets, helicopter services, visas, work permits, travel insurance, pricing, and booking details**.`,
      confidence: 100,
    };
  }

  if (/^(how are you|how are u|how r u|whats up|what is up)$/.test(norm)) {
    return {
      role: "assistant",
      text: `I'm doing great and ready to assist you! What would you like to know about Trip Himalaya's packages or travel services today?`,
      confidence: 100,
    };
  }

  if (/^(who are you|who r u|what are you|who is this)$/.test(norm)) {
    return {
      role: "assistant",
      text:
        `I am **THTT Assistance**, the dedicated AI travel expert for **Trip Himalaya Tours and Travels Pvt. Ltd.**\n\n` +
        `Think of me as your personal guide on **${OFFICIAL_CONTACT.website}** — I read directly from our live catalog so you get verified prices, itineraries, visa rules, and booking steps in seconds.`,
      sources: [{ title: "THTT Assistance", category: "AI Travel Expert", url: "/about" }],
      confidence: 100,
    };
  }

  if (/^(why are you|why are u|why r u|why are you here|what is your purpose|why do you exist)$/.test(norm)) {
    return {
      role: "assistant",
      text:
        `I am here to save your time and help you plan with confidence! Instead of browsing dozens of pages, you can ask me anything in plain English — from trek durations and visa documents to vehicle rates and payment options — and I'll pull the exact verified details from Trip Himalaya's website right away.\n\n` +
        `If a request needs a custom quote or personal consultation, I can also connect you straight to the right specialist team.`,
      confidence: 100,
    };
  }

  if (/\bwhy\b.*\b(trip himalaya|thtt|choose|book with)\b/.test(norm)) {
    const whyCompanyFiller = new Set([
      "why", "should", "i", "we", "you", "choose", "book", "with", "use", "travel",
      "trip", "himalaya", "thtt", "tours", "travels", "is", "are", "the", "a", "an",
      "to", "for", "on", "in", "best", "good",
    ]);
    const extraWhyTokens = norm.split(" ").filter((w) => w.length > 1 && !whyCompanyFiller.has(w));
    if (extraWhyTokens.length === 0) {
      return {
        role: "assistant",
        text:
          `**Why Travel with Trip Himalaya Tours & Travels Pvt. Ltd.?**\n\n` +
          `• **Government Licensed & Verified:** Govt. Reg **354065/81/82**, PAN **621233773**, Tourism License **4584/082/83**\n` +
          `• **Complete All-in-One Service:** Tours, Himalayan Trekking, Adventure Activities, Air Tickets, Hotels, Vehicles, Helicopter Charters, Visas, Work Permits & Travel Insurance\n` +
          `• **Transparent Multi-Currency Pricing & Flexible Payments:** Supports NPR, USD & INR with **eSewa, Khalti, and Pay Later**\n` +
          `• **Dedicated Kathmandu Support Team:** Airport-area office (${OFFICIAL_CONTACT.address}) and direct WhatsApp support at **${OFFICIAL_CONTACT.phone}**`,
        sources: [{ title: "About Us — Trip Himalaya", category: "Company Overview", url: "/about" }],
        confidence: 100,
      };
    }
  }

  if (
    /^(what can you do|what do you do|how can you help|help)$/.test(norm) ||
    /\b(yourself|youself|urself|introduce)\b/.test(norm) ||
    /\babout you\b/.test(norm) ||
    /\b(thtt\s*(ai\s*)?assistance|ask\s+thtt|ai\s+assistance)\b/.test(norm)
  ) {
    return {
      role: "assistant",
      text:
        `I'm **THTT Assistance**, Trip Himalaya's free built-in 24/7 AI travel assistant (there is no charge to chat with me!).\n\n` +
        `**Here is how I can help you right now:**\n` +
        `• **Tours, Treks & Adventure Packages** — prices, durations, itineraries, highlights, inclusions, and policies\n` +
        `• **Hotels, Vehicle Rentals, Air Tickets & Helicopter Services** — room rates, vehicle capacities, and charter options\n` +
        `• **Visas, Work Permits, Travel Insurance & Documentation** — country requirements, fees, and processing times\n` +
        `• **Booking & Payments** — step-by-step checkout with **eSewa, Khalti, or Pay Later** and direct team contacts\n\n` +
        `Try asking me a specific question, like *"What is the price of Everest Base Camp Trek?"* or *"Which countries do you process visas for?"*`,
      sources: [{ title: "About Us — Trip Himalaya", category: "Company Overview", url: "/about" }],
      confidence: 100,
    };
  }

  if (/^(thank you|thanks|thank u|thx|ty|appreciate it|great thanks|ok thanks|okay thank you)$/.test(norm)) {
    return {
      role: "assistant",
      text: `You're very welcome! Feel free to ask if you need any more details about our packages or services.`,
      confidence: 100,
    };
  }

  if (/^(bye|goodbye|see you|good night)$/.test(norm)) {
    return {
      role: "assistant",
      text: `Thank you for visiting **Trip Himalaya Tours & Travels**! Have a wonderful day, and feel free to reach out anytime at **+977-9851420882** or **triphimalayatt@gmail.com**.`,
      confidence: 100,
    };
  }

  return null;
}

function pickVariant(seed: string, variants: string[]): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return variants[h % variants.length];
}

function isVaguePlanningQuery(q: string): boolean {
  const norm = normalizeText(q);
  const words = norm.split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const vaguePhrases =
    /\b(recommend|suggest|best one|something good|anything good|help me choose|plan a trip|i want to travel|travel plan|what should i do|which one is best|guide me)\b/.test(
      norm
    );
  const hasSpecificTopic =
    /\b(tour|trek|adventure|activity|hotel|vehicle|car|jeep|visa|permit|insurance|heli|flight|ticket|document|everest|annapurna|pokhara|kathmandu|lumbini|bandipur|mardi|canada|australia|qatar)\b/.test(
      norm
    );
  return vaguePhrases && !hasSpecificTopic;
}

function isGreeting(q: string): boolean {
  const norm = normalizeText(q);
  return /^(hi|hello|hey|namaste|good morning|good afternoon|good evening|greetings)$/.test(norm);
}

function isLeadOrInquiryIntent(q: string): boolean {
  const norm = normalizeText(q);
  return /\b(quote|inquiry|enquir|callback|call back|custom package|customize|talk to|speak to|agent|consultant|help me book|send inquiry)\b/.test(
    norm
  );
}

interface ServiceOverviewConfig {
  id: string;
  title: string;
  url: string;
  deptName: string;
  docType?: SourceType;
  packageFilter?: (doc: KnowledgeDocument) => boolean;
  matchRegex: RegExp;
  genericWords: Set<string>;
}

const SERVICE_OVERVIEW_CONFIGS: ServiceOverviewConfig[] = [
  {
    id: "heli-services",
    title: "Helicopter Tours & Charter Services",
    url: "/service/heli-services",
    deptName: "Heli Services Team",
    matchRegex: /\b(heli|helicopter|helicopters|chopper)\b/,
    genericWords: new Set(["heli", "helicopter", "helicopters", "chopper", "charter", "tour", "tours"]),
  },
  {
    id: "air-ticket",
    title: "Air Ticketing (Domestic & International)",
    url: "/service/air-ticket",
    deptName: "Air Ticketing Team",
    matchRegex: /\b(airticket|airtickets|air ticket|air ticketing|flight|flights|ticketing|airline|airlines)\b/,
    genericWords: new Set(["airticket", "airtickets", "air", "ticket", "tickets", "ticketing", "flight", "flights", "airline", "airlines", "domestic", "international"]),
  },
  {
    id: "travel-insurance",
    title: "Travel & Trekking Insurance",
    url: "/service/travel-insurance",
    deptName: "Travel Insurance Team",
    docType: "insurance",
    matchRegex: /\b(travelinsurance|insurance|insurances)\b/,
    genericWords: new Set(["travelinsurance", "insurance", "insurances", "coverage"]),
  },
  {
    id: "trekking",
    title: "Himalayan Trekking",
    url: "/service/trekking",
    deptName: "Trekking & Adventure Team",
    docType: "package",
    packageFilter: (p) =>
      `${p.category} ${p.title} ${p.metadata.type || ""}`.toLowerCase().includes("trek"),
    matchRegex: /\b(trek|treks|trekking|hiking|expedition)\b/,
    genericWords: new Set(["trek", "treks", "trekking", "hiking", "expedition", "nepal", "package", "packages"]),
  },
  {
    id: "adventure-activities",
    title: "Adventure Activities",
    url: "/service/adventure-activities",
    deptName: "Trekking & Adventure Team",
    docType: "package",
    packageFilter: (p) =>
      `${p.category} ${p.title} ${p.metadata.type || ""}`.toLowerCase().includes("adventure") ||
      `${p.category} ${p.title} ${p.metadata.type || ""}`.toLowerCase().includes("activity"),
    matchRegex: /\b(adventure|advernture|activity|activities)\b/,
    genericWords: new Set(["adventure", "advernture", "activity", "activities", "nepal", "package", "packages"]),
  },
  {
    id: "visa-services",
    title: "International Visa Services",
    url: "/service/visa-services",
    deptName: "Visa & Documentation Team",
    docType: "visa",
    matchRegex: /\b(visa|visas)\b/,
    genericWords: new Set(["visa", "visas", "embassy", "passport"]),
  },
  {
    id: "tours",
    title: "Tours & Holiday Packages",
    url: "/service/tours",
    deptName: "Tours & Holidays Team",
    docType: "package",
    packageFilter: (p) =>
      `${p.category} ${p.title} ${p.metadata.type || ""}`.toLowerCase().includes("tour"),
    matchRegex: /\b(tour|tours|holiday|holidays)\b/,
    genericWords: new Set(["tour", "tours", "holiday", "holidays", "domestic", "international", "nepal", "package", "packages"]),
  },
  {
    id: "hotel-booking",
    title: "Hotel Booking & Reservations",
    url: "/service/hotel-booking",
    deptName: "Hotel Booking Team",
    docType: "hotel",
    matchRegex: /\b(hotelbooking|hotel|hotels|resort|resorts|accommodation|room|rooms|stay)\b/,
    genericWords: new Set(["hotelbooking", "hotel", "hotels", "resort", "resorts", "booking", "reservation", "accommodation", "room", "rooms", "stay"]),
  },
  {
    id: "vehicle-rental",
    title: "Vehicle Rental & Transfers",
    url: "/service/vehicle-rental",
    deptName: "Vehicle Rental Team",
    docType: "vehicle",
    matchRegex: /\b(vehiclerental|vehicle|vehicles|rental|rentals|transport|transportation)\b/,
    genericWords: new Set(["vehiclerental", "vehicle", "vehicles", "rental", "rentals", "transport", "transportation"]),
  },
  {
    id: "work-permit",
    title: "Foreign Work Permit Services",
    url: "/work-permit",
    deptName: "Visa & Documentation Team",
    docType: "work_permit",
    matchRegex: /\b(workpermit|workpermits|work permit|permits|permit)\b/,
    genericWords: new Set(["workpermit", "workpermits", "work", "permit", "permits", "employment"]),
  },
  {
    id: "documentation",
    title: "Travel & Legal Documentation",
    url: "/documentation",
    deptName: "Visa & Documentation Team",
    docType: "document",
    matchRegex: /\b(documentation|document|documents)\b/,
    genericWords: new Set(["documentation", "document", "documents", "attestation", "noc"]),
  },
  {
    id: "packages",
    title: "Tour & Trek Packages",
    url: "/packages",
    deptName: "Tours & Holidays Team",
    docType: "package",
    matchRegex: /\b(package|packages)\b/,
    genericWords: new Set(["package", "packages"]),
  },
];

const OVERVIEW_FILLER_WORDS = new Set([
  "tell", "about", "what", "which", "are", "the", "your", "have", "has", "offer", "offers",
  "provide", "provides", "info", "information", "details", "detail", "how", "many", "much",
  "price", "prices", "cost", "costs", "duration", "durations", "service", "services",
  "give", "show", "me", "for", "and", "with", "available", "currently", "now", "today",
  "there", "total", "count", "number", "list", "options", "types", "kinds", "categories",
  "please", "can", "you", "could", "would", "does", "thtt", "trip", "himalaya",
  "website", "site", "here", "any", "some", "more", "all", "best", "top", "popular",
  "featured", "good", "get", "know", "find", "data", "may", "item", "items", "things", "stuff", "kindly", "want", "need", "nepal",
  "overview", "summary", "explain", "describe", "planning", "plan", "trip", "next", "month", "week", "year", "hello", "dear", "sir", "madam",
  "process", "procedure", "step", "steps", "book", "booking", "apply", "reserve", "reservation",
  "where", "when", "why", "who", "whose", "whom", "often", "soon", "early", "late",
  "safe", "safety", "expensive", "affordable", "comfortable", "comfort", "accessible",
  "difficult", "difficulty", "convenient", "popular", "crowded", "beautiful", "far", "long",
]);

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 3) return 99;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[b.length];
}

function isFuzzyMatchInSet(token: string, wordSet: Set<string>): boolean {
  if (wordSet.has(token)) return true;
  if (token.length < 5) return false;
  const maxDist = token.length >= 8 ? 3 : 2;
  for (const w of wordSet) {
    if (w.length >= 5 && editDistance(token, w) <= maxDist) return true;
  }
  return false;
}

function matchGeneralServiceOverview(q: string): ServiceOverviewConfig | null {
  const norm = normalizeText(q);
  const tokens = norm.split(" ").filter((w) => w.length > 2);

  // First pass: direct regex match; second pass: fuzzy typo match
  const candidates: ServiceOverviewConfig[] = [
    ...SERVICE_OVERVIEW_CONFIGS.filter((cfg) => cfg.matchRegex.test(norm)),
    ...SERVICE_OVERVIEW_CONFIGS.filter(
      (cfg) => !cfg.matchRegex.test(norm) && tokens.some((t) => isFuzzyMatchInSet(t, cfg.genericWords))
    ),
  ];

  for (const cfg of candidates) {
    // Check if user mentioned a specific item/destination/country beyond generic service & question words
    const specificTokens = tokens.filter(
      (t) =>
        !isFuzzyMatchInSet(t, cfg.genericWords) &&
        !isFuzzyMatchInSet(t, OVERVIEW_FILLER_WORDS)
    );

    if (specificTokens.length === 0) {
      return cfg;
    }

    // Only treat as a specific-item query if any token actually matches a real entity title/location in Vector DB
    const candidateDocs = vectorDb
      .getAllDocs()
      .filter((d) => d.sourceType !== "service" && d.sourceType !== "live_dom" && d.sourceType !== "company_info");
    if (candidateDocs.length > 0) {
      const hitsRealEntity = candidateDocs.some((d) => {
        const hayTokens = normalizeText(`${d.title} ${d.metadata.location || ""}`)
          .split(" ")
          .filter((w) => w.length > 2);
        return specificTokens.some((st) =>
          hayTokens.some((ht) => ht === st || (st.length >= 5 && ht.length >= 5 && editDistance(st, ht) <= 2))
        );
      });
      return hitsRealEntity ? null : cfg;
    }
  }
  return null;
}

function formatServiceOverviewSummary(
  cfg: ServiceOverviewConfig,
  query = ""
): Omit<ChatMessage, "id" | "timestamp"> {
  const allServices = vectorDb.getDocsByType("service");
  const serviceDoc = allServices.find((s) => s.sourceId === cfg.id);
  const team = getTeamInfo(cfg.deptName);

  const normQ = normalizeText(query);
  if (
    /\b(process|procedure|step|steps|how to book|how do i book|how can i book|how to apply|apply)\b/.test(
      normQ
    )
  ) {
    const isVisaOrPermit = cfg.id === "visa-services" || cfg.id === "work-permit" || cfg.id === "documentation";
    const actionWord = isVisaOrPermit ? "Apply / Submit" : "Book";
    const stepDetails = isVisaOrPermit
      ? `**1. Choose Your Destination / Service:** Visit **${cfg.title}** on Trip Himalaya (${cfg.url}) and select the required country or document service.\n` +
      `**2. Sign In / Register:** Log in to your Trip Himalaya account to start your application.\n` +
      `**3. Submit Details & Documents:** Fill in the application form and prepare your required documents (passport, photos, financial/employment proof as applicable).\n` +
      `**4. Pay Online:** Complete the processing fee via **eSewa, Khalti, or Pay Later**.\n` +
      `**5. Verification & Updates:** Our **${team.name}** (**+977-${team.phone}** | **${team.email}**) reviews your file and guides you through submission.`
      : `**1. Browse & Select:** Open **${cfg.title}** on Trip Himalaya (${cfg.url}) and pick your preferred option, dates, or package.\n` +
      `**2. Sign In / Register:** Log in to your Trip Himalaya account (or create one in seconds).\n` +
      `**3. Fill Booking Details:** Click **Book Now** / **Get Book** and enter your travel dates, guest count, and contact details.\n` +
      `**4. Choose Payment Method:** Pay securely via **eSewa, Khalti, or Pay Later**.\n` +
      `**5. Confirmation & Support:** Receive booking confirmation directly, or reach our **${team.name}** at **+977-${team.phone}** (**${team.email}**) for custom requests.`;

    return {
      role: "assistant",
      text: `**How to ${actionWord} — ${cfg.title} Process:**\n\n${stepDetails}`,
      sources: [
        {
          title: cfg.title,
          category: "Booking Process",
          url: cfg.url,
        },
      ],
      confidence: 98,
    };
  }

  let docs = cfg.docType ? vectorDb.getDocsByType(cfg.docType) : [];
  if (cfg.packageFilter) {
    docs = docs.filter(cfg.packageFilter);
  }

  // Paragraph 1: Core service description from website
  const para1 = serviceDoc
    ? serviceDoc.content.replace(/Dedicated Team:.*$/i, "").trim()
    : `Trip Himalaya offers reliable ${cfg.title.toLowerCase()} designed for domestic and international travelers.`;

  // Paragraph 2: Live items summary (counts, examples/locations, durations, price range)
  const samples = Array.from(
    new Set(
      docs
        .map((d) => d.metadata.location || d.title.replace(/\s*Visa$/i, ""))
        .filter(
          (v): v is string =>
            Boolean(v && v.trim()) &&
            !/\b(lorem|ipsum|tenetur|consectetur|adipiscing|labore|dolore|aliquip)\b/i.test(v)
        )
    )
  ).slice(0, 5);

  const durations = Array.from(
    new Set(
      docs
        .map((d) => d.metadata.duration)
        .filter((d): d is string => Boolean(d && d.trim()))
    )
  ).slice(0, 4);

  const prices = docs
    .map((d) => Number(String(d.metadata.price || "").replace(/[^0-9.]/g, "")))
    .filter((n) => n > 0);
  const minPrice = prices.length ? Math.min(...prices) : null;
  const maxPrice = prices.length ? Math.max(...prices) : null;

  const detailBits: string[] = [];
  if (docs.length > 0) {
    detailBits.push(`We currently have ${docs.length} active options listed under ${cfg.title} on our website`);
  }
  if (samples.length > 0) {
    detailBits.push(`including ${samples.join(", ")}`);
  }
  const durationLabel = cfg.id === "visa-services" ? "processing times" : "durations";
  if (durations.length > 0) {
    detailBits.push(`with ${durationLabel} such as ${durations.join(", ")}`);
  }
  if (minPrice !== null && maxPrice !== null) {
    detailBits.push(
      minPrice === maxPrice
        ? `starting around NPR ${minPrice.toLocaleString()}`
        : `ranging from NPR ${minPrice.toLocaleString()} to NPR ${maxPrice.toLocaleString()}`
    );
  }

  const para2 =
    detailBits.length > 0
      ? `${detailBits.join(", ")}.`
      : `Our team handles end-to-end arrangements, transparent pricing in NPR, USD, or INR, and personalized assistance tailored to your schedule.`;

  // Paragraph 3: Booking & natural guiding question
  const closingPrompt = pickVariant(cfg.id, [
    `You can explore full details and book online after logging in using eSewa, Khalti, or Pay Later. Which destination or option are you most interested in?`,
    `Our ${team.name} (+977-${team.phone} | ${team.email}) is happy to customize this for your dates and group size. Would you like me to list the specific options or check pricing for a particular one?`,
    `You can book or apply directly on our website after signing in. Let me know which specific option you'd like to explore, or if you have a preferred date or budget in mind!`,
  ]);
  const para3 = closingPrompt;

  return {
    role: "assistant",
    text: `${para1}\n\n${para2}\n\n${para3}`,
    sources: [
      {
        title: cfg.title,
        category: "Website Service",
        url: cfg.url,
      },
    ],
    confidence: 100,
  };
}

function detectTargetSourceTypes(q: string): SourceType[] {
  const norm = normalizeText(q);

  if (/\b(blog|blogs|article|articles|story|stories|news)\b/.test(norm)) {
    return ["blog", "travel_guide"];
  }
  if (/\b(photo|photos|gallery|galleries|picture|pictures|image|images)\b/.test(norm)) {
    return ["gallery"];
  }
  if (/\b(insurance|medical|evacuation)\b/.test(norm)) {
    return ["insurance", "service"];
  }
  if (/\b(work permit|permit|employment)\b/.test(norm)) {
    return ["work_permit", "document", "service"];
  }
  if (/\b(visa|visas|embassy|passport)\b/.test(norm)) {
    return ["visa", "document", "service"];
  }
  if (/\b(package|packages|tour|tours|trek|treks|trekking|adventure|activity|activities|itinerary|everest|annapurna|pokhara|chitwan|lumbini|langtang|mardi|mustang|bandipur)\b/.test(norm)) {
    return ["package", "service"];
  }
  if (/\b(hotel|hotels|resort|resorts|room|rooms|stay|accommodation)\b/.test(norm)) {
    return ["hotel", "service"];
  }
  if (/\b(vehicle|vehicles|car|jeep|hiace|bus|coaster|rental|airport transfer)\b/.test(norm)) {
    return ["vehicle", "service"];
  }
  if (/\b(document|documents|documentation|attestation|noc)\b/.test(norm)) {
    return ["document", "service"];
  }
  if (/\b(payment|esewa|khalti|pay later|contact|phone|email|address|office|whatsapp)\b/.test(norm)) {
    return ["company_info"];
  }

  // Default: search meaningful structured website entities (exclude raw live_dom, blogs, galleries)
  return ["package", "service", "hotel", "vehicle", "visa", "work_permit", "insurance", "document", "company_info"];
}

function inferDepartmentFromQuery(q: string, topDoc?: KnowledgeDocument): string {
  if (topDoc?.metadata?.department) return String(topDoc.metadata.department);
  const norm = normalizeText(q);
  if (norm.includes("trek") || norm.includes("everest") || norm.includes("annapurna") || norm.includes("adventure")) {
    return "Trekking & Adventure Team";
  }
  if (norm.includes("tour") || norm.includes("package") || norm.includes("holiday")) {
    return "Tours & Holidays Team";
  }
  if (norm.includes("visa") || norm.includes("permit") || norm.includes("document")) {
    return "Visa & Documentation Team";
  }
  if (norm.includes("hotel") || norm.includes("resort") || norm.includes("room")) {
    return "Hotel Booking Team";
  }
  if (norm.includes("vehicle") || norm.includes("car") || norm.includes("jeep") || norm.includes("bus")) {
    return "Vehicle Rental Team";
  }
  if (norm.includes("insurance")) {
    return "Travel Insurance Team";
  }
  if (norm.includes("heli") || norm.includes("helicopter")) {
    return "Heli Services Team";
  }
  if (norm.includes("flight") || norm.includes("ticket") || norm.includes("air")) {
    return "Air Ticketing Team";
  }
  return "Customer Support Team";
}

function formatDetailedDoc(doc: KnowledgeDocument, query: string): string {
  const norm = normalizeText(query);

  // If contextDoc is a service overview (e.g. after "how many trekking packages available" -> "what are they")
  if (doc.sourceType === "service") {
    const cfg = SERVICE_OVERVIEW_CONFIGS.find((c) => c.id === doc.sourceId);
    if (cfg?.docType) {
      let items = vectorDb.getDocsByType(cfg.docType);
      if (cfg.packageFilter) items = items.filter(cfg.packageFilter);
      if (items.length > 0) {
        const listLines = items.slice(0, 8).map((item) => {
          const meta = [item.metadata.price, item.metadata.duration, item.metadata.location]
            .filter(Boolean)
            .join(" | ");
          return `• **${item.title}**${meta ? ` — ${meta}` : ""}`;
        });
        return `**Available ${cfg.title} Options (${items.length}):**\n\n${listLines.join("\n")}\n\nAsk me about any of these by name for full details, itinerary, or how to book!`;
      }
    }
  }

  const lines: string[] = [`**${doc.title}** (${doc.category})`];

  const metaParts: string[] = [];
  if (doc.metadata.price) metaParts.push(`Price: ${doc.metadata.price}`);
  if (doc.metadata.duration) metaParts.push(`Duration: ${doc.metadata.duration}`);
  if (doc.metadata.location) metaParts.push(`Location: ${doc.metadata.location}`);
  if (metaParts.length > 0) {
    lines.push(metaParts.join(" | "));
  }

  // Targeted follow-up if asking specifically for price/duration/highlights/inclusions
  if (/\b(price|cost|fee|rate|budget)\b/.test(norm) && !/\b(detail|details|more|full|all)\b/.test(norm)) {
    return `${lines.join("\n")}\n\nYou can book this directly on our website using eSewa, Khalti, or Pay Later after logging in.`;
  }
  if (/\b(duration|days|long|time)\b/.test(norm) && !/\b(detail|details|more|full|all)\b/.test(norm)) {
    return `${lines.join("\n")}`;
  }
  if (/(itinerar|itenar|itener|roadmap|schedule)/.test(norm)) {
    const itins = Array.isArray(doc.metadata.itineraries) ? (doc.metadata.itineraries as string[]) : [];
    if (itins.length > 0) {
      return `**${doc.title} — Day-by-Day Itinerary**\n${itins.map((it) => `• ${it}`).join("\n")}`;
    }
    const liveDomDoc = vectorDb.getDocsByType("live_dom").find((d) => d.url === doc.url);
    if (liveDomDoc) {
      const idx = liveDomDoc.content.search(/Trip Roadmap|DAY-BY-DAY DETAILED ITINERARY|\bDAY 1\b/i);
      if (idx >= 0) {
        const snippet = liveDomDoc.content.slice(idx, idx + 700).trim();
        return `**${doc.title} — Itinerary**\n${snippet}`;
      }
    }
  }
  if (/(highlight|heighlight|highligt|hilight)/.test(norm)) {
    const hls = Array.isArray(doc.metadata.highlights) ? (doc.metadata.highlights as string[]) : [];
    if (hls.length > 0) {
      return `**${doc.title} — Highlights**\n${hls.map((h) => `• ${h}`).join("\n")}`;
    }
    const liveDomDoc = vectorDb.getDocsByType("live_dom").find((d) => d.url === doc.url);
    if (liveDomDoc) {
      const idx = liveDomDoc.content.search(/Trip Highlights|Destination Highlights/i);
      if (idx >= 0) {
        return `**${doc.title} — Highlights**\n${liveDomDoc.content.slice(idx, idx + 600).trim()}`;
      }
    }
  }
  // Check exclusions ("not included" / "exclusions") BEFORE inclusions ("included")
  if (/(not\s+includ|exclud|exlcud|exclusion)/.test(norm)) {
    const excs = Array.isArray(doc.metadata.exclusions) ? (doc.metadata.exclusions as string[]) : [];
    if (excs.length > 0) {
      return `**${doc.title} — Not Included / Exclusions**\n${excs.map((exc) => `• ${exc}`).join("\n")}`;
    }
    const contentMatch = doc.content.match(/Excluded\s*\/\s*Exclusions:\s*([^.]+)/i);
    if (contentMatch?.[1]) {
      const items = contentMatch[1].split(",").map((s) => s.trim()).filter(Boolean);
      if (items.length > 0) {
        return `**${doc.title} — Not Included / Exclusions**\n${items.map((exc) => `• ${exc}`).join("\n")}`;
      }
    }
    const liveDomDoc = vectorDb.getDocsByType("live_dom").find((d) => d.url === doc.url);
    if (liveDomDoc) {
      const idx = liveDomDoc.content.search(/What's Excluded|Exclusions|Not Included/i);
      if (idx >= 0) {
        return `**${doc.title} — Not Included / Exclusions**\n${liveDomDoc.content.slice(idx, idx + 600).trim()}`;
      }
    }
    const team = getTeamInfo(String(doc.metadata.department || "Tours & Trekking Team"));
    return `Exclusion details for **${doc.title}** are not listed separately.\n\nPlease contact our **${team.name}** at **+977-${team.phone}** (${team.email}) for full details.`;
  }
  if (/(includ|inlcud|inclusion)/.test(norm)) {
    const incs = Array.isArray(doc.metadata.inclusions) ? (doc.metadata.inclusions as string[]) : [];
    if (incs.length > 0) {
      return `**${doc.title} — Included / Inclusions**\n${incs.map((inc) => `• ${inc}`).join("\n")}`;
    }
    const contentMatch = doc.content.match(/Included\s*\/\s*Inclusions:\s*([^.]+)/i);
    if (contentMatch?.[1]) {
      const items = contentMatch[1].split(",").map((s) => s.trim()).filter(Boolean);
      if (items.length > 0) {
        return `**${doc.title} — Included / Inclusions**\n${items.map((inc) => `• ${inc}`).join("\n")}`;
      }
    }
    const liveDomDoc = vectorDb.getDocsByType("live_dom").find((d) => d.url === doc.url);
    if (liveDomDoc) {
      const idx = liveDomDoc.content.search(/What's Included|Inclusions|Included/i);
      if (idx >= 0) {
        return `**${doc.title} — Included / Inclusions**\n${liveDomDoc.content.slice(idx, idx + 600).trim()}`;
      }
    }
    const team = getTeamInfo(String(doc.metadata.department || "Tours & Trekking Team"));
    return `Inclusion details for **${doc.title}** are not listed separately.\n\nPlease contact our **${team.name}** at **+977-${team.phone}** (${team.email}) for full details.`;
  }
  if (/(document|documents|documnt|requirement|requirements|paperwork)/.test(norm)) {
    const docsList = Array.isArray(doc.metadata.documents) ? (doc.metadata.documents as string[]) : [];
    if (docsList.length > 0) {
      return `**${doc.title} — Required Documents**\n${docsList.map((d) => `• ${d}`).join("\n")}`;
    }
  }
  if (/(tier|tiers|pricing|fee|fees)/.test(norm)) {
    const tiers = Array.isArray(doc.metadata.pricingTiers) ? (doc.metadata.pricingTiers as string[]) : [];
    if (tiers.length > 0) {
      return `**${doc.title} — Pricing Tiers**\n${tiers.map((t) => `• ${t}`).join("\n")}`;
    }
  }
  if (/(faq|faqs|question|questions)/.test(norm)) {
    const faqs = Array.isArray(doc.metadata.faqs) ? (doc.metadata.faqs as string[]) : [];
    if (faqs.length > 0) {
      return `**${doc.title} — FAQs**\n${faqs.slice(0, 5).map((f) => `• ${f}`).join("\n")}`;
    }
  }
  if (/(polic|policy|policies|cancel|refund|terms)/.test(norm)) {
    const policies = Array.isArray(doc.metadata.policies) ? (doc.metadata.policies as string[]) : [];
    if (policies.length > 0) {
      return `**${doc.title} — Policies**\n${policies.map((p) => `• ${p}`).join("\n")}`;
    }
    const liveDomDoc = vectorDb.getDocsByType("live_dom").find((d) => d.url === doc.url);
    if (liveDomDoc) {
      const idx = liveDomDoc.content.search(/Policies|Cancellation|Refund|Terms/i);
      if (idx >= 0) {
        return `**${doc.title} — Policies**\n${liveDomDoc.content.slice(idx, idx + 600).trim()}`;
      }
    }
    const team = getTeamInfo(String(doc.metadata.department || "Customer Support Team"));
    return `Policy details for **${doc.title}** are not listed separately on the website.\n\nPlease contact our **${team.name}** at **+977-${team.phone}** (${team.email}) for exact policy terms.`;
  }

  // WH-question targeted extraction (Where, How much/expensive/affordable, How long/soon, How difficult/safe/comfortable, Why/How beautiful/popular)
  if (/\b(where|far|accessible)\b/.test(norm) && doc.metadata.location) {
    return `**${doc.title} — Location & Accessibility**\n• **Location:** ${doc.metadata.location}\n\n${extractCleanDescription(doc, 2, query) || `Departures and transfers are arranged from ${OFFICIAL_CONTACT.address}.`}`;
  }
  if (/\b(how much|expensive|affordable|price|cost|budget)\b/.test(norm) && doc.metadata.price) {
    const tiers = Array.isArray(doc.metadata.pricingTiers) ? (doc.metadata.pricingTiers as string[]) : [];
    const tierBlock = tiers.length > 0 ? `\n\n**Pricing Tiers:**\n${tiers.slice(0, 5).map((t) => `• ${t}`).join("\n")}` : "";
    return `**${doc.title} — Pricing**\n• **Starting Price:** ${doc.metadata.price} (supports NPR, USD & INR)${tierBlock}\n\nYou can book online using **eSewa, Khalti, or Pay Later** after logging in.`;
  }
  if (/\b(how long|when|soon|early|late|often|duration)\b/.test(norm) && (doc.metadata.duration || (Array.isArray(doc.metadata.itineraries) && doc.metadata.itineraries.length > 0))) {
    const itins = Array.isArray(doc.metadata.itineraries) ? (doc.metadata.itineraries as string[]) : [];
    const itinPreview = itins.length > 0 ? `\n\n**Schedule Overview:**\n${itins.slice(0, 4).map((it) => `• ${it}`).join("\n")}` : "";
    return `**${doc.title} — Duration & Schedule**\n${doc.metadata.duration ? `• **Duration / Processing Time:** ${doc.metadata.duration}` : ""}${itinPreview}`;
  }
  if (/\b(safe|safety|difficult|difficulty|comfortable|comfort|convenient|popular|crowded|beautiful|why)\b/.test(norm)) {
    const desc = extractCleanDescription(doc, 4, query);
    const hls = Array.isArray(doc.metadata.highlights) ? (doc.metadata.highlights as string[]) : [];
    const hlBlock = hls.length > 0 ? `\n\n**Highlights:**\n${hls.slice(0, 4).map((h) => `• ${h}`).join("\n")}` : "";
    if (desc || hlBlock) {
      return `**${doc.title}**\n\n${desc}${hlBlock}`;
    }
  }

  // Full detailed description (merge live_dom content for that URL if API summary is brief)
  const cleanDesc = extractCleanDescription(doc, 6, query);
  if (cleanDesc) {
    lines.push(cleanDesc);
  }

  if (Array.isArray(doc.metadata.highlights) && doc.metadata.highlights.length > 0) {
    lines.push(`**Highlights:**\n${(doc.metadata.highlights as string[]).slice(0, 6).map((h) => `• ${h}`).join("\n")}`);
  }
  if (Array.isArray(doc.metadata.itineraries) && (doc.metadata.itineraries as string[]).length > 0) {
    lines.push(`**Day-by-Day Itinerary:**\n${(doc.metadata.itineraries as string[]).slice(0, 7).map((it) => `• ${it}`).join("\n")}`);
  }
  if (Array.isArray(doc.metadata.inclusions) && (doc.metadata.inclusions as string[]).length > 0) {
    lines.push(`**Included:**\n${(doc.metadata.inclusions as string[]).slice(0, 6).map((inc) => `• ${inc}`).join("\n")}`);
  }
  if (Array.isArray(doc.metadata.exclusions) && (doc.metadata.exclusions as string[]).length > 0) {
    lines.push(`**Not Included:**\n${(doc.metadata.exclusions as string[]).slice(0, 5).map((exc) => `• ${exc}`).join("\n")}`);
  }
  if (Array.isArray(doc.metadata.policies) && (doc.metadata.policies as string[]).length > 0) {
    lines.push(`**Policies:**\n${(doc.metadata.policies as string[]).slice(0, 4).map((p) => `• ${p}`).join("\n")}`);
  }
  if (Array.isArray(doc.metadata.documents) && (doc.metadata.documents as string[]).length > 0) {
    lines.push(`**Required Documents:**\n${(doc.metadata.documents as string[]).slice(0, 6).map((d) => `• ${d}`).join("\n")}`);
  }
  if (Array.isArray(doc.metadata.pricingTiers) && (doc.metadata.pricingTiers as string[]).length > 0) {
    lines.push(`**Pricing Tiers:**\n${(doc.metadata.pricingTiers as string[]).slice(0, 5).map((t) => `• ${t}`).join("\n")}`);
  }

  lines.push(
    `**How to Book:** Log in on Trip Himalaya, click **Book Now** / **Get Book**, fill in your travel details, and pay via **eSewa, Khalti, or Pay Later**.`
  );

  return lines.join("\n\n");
}

function isFollowUpQuery(q: string): boolean {
  const norm = normalizeText(q);
  const words = norm.split(" ").filter(Boolean);
  const wordCount = words.length;

  const hasPronounRef = /\b(it|its|this|that|them|those|they|their|ones|same|above)\b/.test(norm);
  const hasFollowUpIntent =
    /(detail|elaborate|explain|full|more|overview|not\s+includ|includ|inclusion|inlcud|exclud|exclusion|exlcud|highlight|heighlight|highligt|hilight|itinerar|itenar|itener|roadmap|schedule|price|cost|duration|days|book|faq|polic|tier|pricing|fee|requirement|document)/.test(
      norm
    );

  // Check if the query already names a specific new place/service
  const hasNewEntity = /\b(everest|annapurna|langtang|mardi|mustang|pokhara|chitwan|lumbini|muktinath|kathmandu|bali|dubai|thailand|singapore|europe|visa|permit|hotel|vehicle|insurance|heli|flight|contact|email|phone)\b/.test(
    norm
  );

  return (hasPronounRef || (hasFollowUpIntent && wordCount <= 5)) && !hasNewEntity;
}

function findLastContextDoc(chatHistory: ChatMessage[], currentPath?: string): KnowledgeDocument | null {
  const structuredDocs = vectorDb.getAllDocs().filter((d) => d.sourceType !== "live_dom");

  // 1. Search backwards through chatHistory for the last referenced structured source
  for (let i = chatHistory.length - 1; i >= 0; i--) {
    const msg = chatHistory[i];
    if (msg.role === "assistant" && msg.sources && msg.sources.length > 0) {
      const lastSrc = msg.sources[0];
      if (lastSrc.url === "/about") {
        const companyDoc = structuredDocs.find((d) => d.id === "company_info:overview");
        if (companyDoc) return companyDoc;
      }
      const match =
        structuredDocs.find((d) => d.url === lastSrc.url && d.title === lastSrc.title) ||
        structuredDocs.find((d) => d.url === lastSrc.url) ||
        structuredDocs.find((d) => d.title === lastSrc.title);
      if (match) return match;
    }
  }

  // 2. Fallback: check if the user is currently viewing a specific item or service page
  if (currentPath && currentPath !== "/") {
    const pageMatch = structuredDocs.find((d) => d.url === currentPath);
    if (pageMatch) return pageMatch;
  }

  return null;
}

function fixTextSpacing(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/([.!?])([A-Za-z])/g, "$1 $2")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b(BOOK NOW|WHATSAPP INSTANT INQUIRY|Pricing Options|NEPALI|USD|INR)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function rankExtractiveSentences(sentences: string[], maxSentences: number, query?: string): string {
  if (!query || sentences.length <= maxSentences) {
    return sentences.slice(0, maxSentences).join(" ");
  }
  const qTokens = normalizeText(query)
    .split(" ")
    .filter((w) => w.length > 2 && !GENERIC_ASPECT_WORDS.has(w));
  if (qTokens.length === 0) {
    return sentences.slice(0, maxSentences).join(" ");
  }

  const scored = sentences.map((sentence, idx) => {
    const normSent = normalizeText(sentence);
    let hits = 0;
    for (const qt of qTokens) {
      if (normSent.includes(qt)) hits++;
    }
    return { sentence, idx, hits };
  });

  const maxHits = Math.max(...scored.map((s) => s.hits));
  if (maxHits === 0) {
    return sentences.slice(0, maxSentences).join(" ");
  }

  const picked = scored
    .sort((a, b) => (b.hits !== a.hits ? b.hits - a.hits : a.idx - b.idx))
    .slice(0, maxSentences)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.sentence);

  return picked.join(" ");
}

function extractCleanDescription(doc: KnowledgeDocument, maxSentences = 3, query?: string): string {
  let desc = doc.content || "";
  if (desc.toLowerCase().startsWith(doc.title.toLowerCase())) {
    desc = desc.slice(doc.title.length).replace(/^[.\s:-]+/, "");
  }

  // Remove structured sections already formatted separately & deduplicate repeated sentences
  const seenSentences = new Set<string>();
  const apiSentences = fixTextSpacing(desc)
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => {
      if (
        s.length <= 15 ||
        /^(Category|Location|Duration|Starting Price|Price|Type|Seats|Fee|Processing Time|Highlights|Itinerary|Inclusions|Exclusions|Pricing Tiers|Policies|FAQs|Required Documents):/i.test(
          s
        )
      ) {
        return false;
      }
      const key = s.toLowerCase();
      if (seenSentences.has(key)) return false;
      seenSentences.add(key);
      return true;
    });

  // Prefer clean API description when available; only fall back to live_dom if API description is empty
  if (apiSentences.length > 0) {
    return rankExtractiveSentences(apiSentences, maxSentences, query);
  }

  const liveDomDoc = vectorDb
    .getDocsByType("live_dom")
    .find((d) => d.url === doc.url);

  if (liveDomDoc) {
    const cleanedDom = fixTextSpacing(
      liveDomDoc.content
        .replace(/^.*?OVERVIEW\s+POLICIES\s+FAQS\s+TESTIMONIES\s*/i, "")
        .replace(/^.*?STARTS FROM\s*NPR\s*[\d,.]+\s*/i, "")
    );

    const domSentences = cleanedDom
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 15);

    return domSentences.slice(0, maxSentences).join(" ");
  }

  return "";
}

function formatDocSummary(doc: KnowledgeDocument): string {
  const sections: string[] = [`**${doc.title}**`];

  const metaLines: string[] = [];
  if (doc.metadata.price) metaLines.push(`• **Price:** ${doc.metadata.price}`);
  if (doc.metadata.duration) metaLines.push(`• **Duration:** ${doc.metadata.duration}`);
  if (doc.metadata.location) metaLines.push(`• **Location:** ${doc.metadata.location}`);
  if (metaLines.length > 0) {
    sections.push(metaLines.join("\n"));
  }

  const cleanDesc = extractCleanDescription(doc);
  if (cleanDesc) {
    sections.push(cleanDesc);
  } else {
    const fallbackParts = [
      `${doc.title} is a curated ${doc.category} experience offered by Trip Himalaya`,
      doc.metadata.location ? `in ${doc.metadata.location}` : "",
      doc.metadata.duration ? `spanning ${doc.metadata.duration}` : "",
      doc.metadata.price ? `starting from ${doc.metadata.price}` : "",
    ].filter(Boolean);
    sections.push(`${fallbackParts.join(" ")}.`);
  }

  if (Array.isArray(doc.metadata.highlights) && doc.metadata.highlights.length > 0) {
    sections.push(`**Key Highlights:** ${doc.metadata.highlights.slice(0, 4).join(", ")}`);
  }

  const followUpPrompt =
    doc.sourceType === "visa" || doc.sourceType === "work_permit" || doc.sourceType === "document"
      ? pickVariant(doc.id, [
        `Would you like me to share the **required documents, processing steps, or how to apply**?`,
        `If you'd like, I can also share the **document checklist, fee tiers, or team contact details** for this.`,
      ])
      : doc.sourceType === "hotel" || doc.sourceType === "vehicle" || doc.sourceType === "insurance"
        ? pickVariant(doc.id, [
          `Would you like to know the **pricing details, inclusions, policies, or how to book**?`,
          `Let me know if you'd like to check **availability, policies, or booking steps** for this option.`,
        ])
        : pickVariant(doc.id, [
          `Would you like to see the **day-by-day itinerary, what's included, policies, or how to book**?`,
          `If you're planning this trip, I can also share the **full itinerary, highlights, inclusions, or booking steps** — just ask!`,
        ]);

  sections.push(followUpPrompt);

  return sections.join("\n\n");
}

function buildNotFoundResponse(query: string, deptName: string): Omit<ChatMessage, "id" | "timestamp"> {
  const team = getTeamInfo(deptName);
  return {
    role: "assistant",
    text:
      `We could not find specific details for **"${query}"** on the Trip Himalaya website.\n\n` +
      `Please contact our **${team.name}** directly for accurate information:\n` +
      `• **Phone / WhatsApp**: +977-${team.phone} (Main Desk: ${OFFICIAL_CONTACT.phone})\n` +
      `• **Email**: ${team.email} | ${OFFICIAL_CONTACT.email}\n` +
      `• **Office**: ${OFFICIAL_CONTACT.address}`,
    showContactFallback: true,
    leadDepartment: team.name,
    leadContext: query,
    confidence: 0,
  };
}

/**
 * Website-grounded Expert AI Query Engine.
 * Strictly answers from the Vector DB populated from this website,
 * using the individual user's chat history for follow-up context.
 */
export function answerQuestion(
  query: string,
  behavior: UserBehaviorProfile,
  chatHistory: ChatMessage[] = []
): Omit<ChatMessage, "id" | "timestamp"> {
  const rawTrimmed = query.trim();
  const trimmed = stripNegatedClauses(rawTrimmed) || rawTrimmed;

  if (isGreeting(trimmed)) {
    return {
      role: "assistant",
      text:
        `Namaste! How can I help you today? You can ask about any **tour or trek package, price, duration, hotel, vehicle rental, visa, work permit, insurance, or booking**.`,
      suggestedActions: [
        { label: "Explore Packages", type: "navigate", value: "/packages" },
        { label: "Send an Inquiry", type: "open_lead_form", value: "Customer Support Team" },
      ],
    };
  }

  const conversationalReply = handleConversationalIntent(trimmed);
  if (conversationalReply) {
    return conversationalReply;
  }

  // 1. Check affirmative reply ("yes", "ok", "sure") against chat history / active page first
  const subjectTokens = extractSubjectTokens(trimmed);
  const currentPath = behavior.visitedPaths[behavior.visitedPaths.length - 1];
  const contextDoc = findLastContextDoc(chatHistory, currentPath);

  if (isAffirmativeReply(trimmed)) {
    if (contextDoc) {
      return {
        role: "assistant",
        text: formatDetailedDoc(contextDoc, "full details"),
        sources: [
          {
            title: contextDoc.title,
            category: contextDoc.category,
            url: contextDoc.url,
            price: contextDoc.metadata.price,
            duration: contextDoc.metadata.duration,
          },
        ],
        leadDepartment: inferDepartmentFromQuery(trimmed, contextDoc),
        leadContext: `Inquiry about ${contextDoc.title}`,
        confidence: 100,
      };
    }
    return {
      role: "assistant",
      text: `Sure — which specific **package, hotel, vehicle, visa, or service** would you like details for?`,
      confidence: 80,
    };
  }

  // Check if user directly named a numbered item like "hotel 1", "hotel 2", "1", "2"
  const numRefMatch = normalizeText(trimmed).match(/^(?:hotel\s*)?#?([1-9]\d?)\b|\b(?:hotel)\s*#?([1-9]\d?)\b/);
  if (numRefMatch) {
    const pickedNum = numRefMatch[1] || numRefMatch[2];
    const numberedDoc = vectorDb
      .getAllDocs()
      .find((d) => new RegExp(`#${pickedNum}\\b|\\b${pickedNum}$`, "i").test(d.title) && (normalizeText(trimmed).includes("hotel") ? d.sourceType === "hotel" : true));
    if (numberedDoc) {
      return {
        role: "assistant",
        text: formatDetailedDoc(numberedDoc, trimmed),
        sources: [
          {
            title: numberedDoc.title,
            category: numberedDoc.category,
            url: numberedDoc.url,
            price: numberedDoc.metadata.price,
            duration: numberedDoc.metadata.duration,
          },
        ],
        leadDepartment: inferDepartmentFromQuery(trimmed, numberedDoc),
        leadContext: `Inquiry about ${numberedDoc.title}`,
        confidence: 95,
      };
    }
  }

  function parseNumericValue(raw: unknown): number | null {
    if (!raw) return null;
    const num = Number(String(raw).replace(/[^0-9.]/g, ""));
    return Number.isFinite(num) && num > 0 ? num : null;
  }

  function handleComparisonOrBestQuery(
    query: string,
    contextDoc: KnowledgeDocument | null,
    chatHistory: ChatMessage[]
  ): Omit<ChatMessage, "id" | "timestamp"> | null {
    const norm = normalizeText(query);
    const isCompare = /\b(compare|comparison|difference|differences|versus|vs)\b/.test(norm);
    const isBestPick =
      /\b(which\s+(?:one|package|tour|trek|hotel|vehicle|visa|option|service)\s+is\s+(?:best|better|cheaper|cheapest|affordable|shortest|longest|recommended))\b/.test(
        norm
      ) ||
      (/\b(among|between|out of)\b/.test(norm) && /\b(best|better|recommend|choose|pick)\b/.test(norm));

    if (!isCompare && !isBestPick) return null;

    const docsToCompare: KnowledgeDocument[] = [];
    const addDoc = (d: KnowledgeDocument | undefined | null) => {
      if (!d || d.sourceType === "live_dom") return;
      if (!docsToCompare.some((existing) => existing.id === d.id)) {
        docsToCompare.push(d);
      }
    };

    // 1. Check if query explicitly names 2+ items/services separated by "and" / "vs" / "or"
    if (/\b(and|vs|versus|or)\b/.test(norm)) {
      const cleaned = norm
        .replace(/^(compare|comparison of|difference between|which is better|which is best|between)\s+/i, "")
        .trim();
      const parts = cleaned
        .split(/\b(?:and|vs|versus|or)\b/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 3);
      if (parts.length >= 2) {
        for (const part of parts.slice(0, 4)) {
          const partHits = vectorDb.search(part, 3);
          const preferred = partHits.find((h) => h.doc.sourceType !== "live_dom" && h.score >= 0.25);
          addDoc(preferred?.doc);
        }
      }
    }

    // 2. If fewer than 2 explicit items matched, resolve from chatHistory / contextDoc / service category
    if (docsToCompare.length < 2) {
      let matchedCfg =
        SERVICE_OVERVIEW_CONFIGS.find((c) => c.matchRegex.test(norm)) ||
        (contextDoc?.sourceType === "service"
          ? SERVICE_OVERVIEW_CONFIGS.find((c) => c.id === contextDoc.sourceId || c.url === contextDoc.url)
          : undefined);

      if (!matchedCfg) {
        for (let i = chatHistory.length - 1; i >= 0 && !matchedCfg; i--) {
          const msg = chatHistory[i];
          if (msg.role === "assistant" && msg.sources) {
            for (const src of msg.sources) {
              matchedCfg = SERVICE_OVERVIEW_CONFIGS.find(
                (c) => c.url === src.url || c.title === src.title
              );
              if (matchedCfg) break;
            }
          }
        }
      }

      if (matchedCfg?.docType) {
        let items = vectorDb.getDocsByType(matchedCfg.docType);
        if (matchedCfg.packageFilter) items = items.filter(matchedCfg.packageFilter);
        items.slice(0, 5).forEach(addDoc);
      }
    }

    if (docsToCompare.length < 2) {
      // Check last assistant message sources if it listed multiple items
      for (let i = chatHistory.length - 1; i >= 0; i--) {
        const msg = chatHistory[i];
        if (msg.role === "assistant" && msg.sources && msg.sources.length >= 2) {
          for (const src of msg.sources.slice(0, 5)) {
            const found = vectorDb.getAllDocs().find((d) => d.title === src.title && d.sourceType !== "live_dom");
            addDoc(found);
          }
          if (docsToCompare.length >= 2) break;
        }
      }
    }

    if (docsToCompare.length < 2) return null;

    const lines = docsToCompare.slice(0, 5).map((d) => {
      const meta = [
        d.metadata.price ? `Price: ${d.metadata.price}` : "",
        d.metadata.duration ? `Duration: ${d.metadata.duration}` : "",
        d.metadata.location ? `Location: ${d.metadata.location}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
      const hl = Array.isArray(d.metadata.highlights) && d.metadata.highlights.length > 0
        ? ` — Highlights: ${(d.metadata.highlights as string[]).slice(0, 2).join(", ")}`
        : "";
      return `• **${d.title}**${meta ? ` (${meta})` : ""}${hl}`;
    });

    // Objective comparison insights strictly from available metadata
    const insights: string[] = [];
    const withPrices = docsToCompare
      .map((d) => ({ doc: d, val: parseNumericValue(d.metadata.price) }))
      .filter((x): x is { doc: KnowledgeDocument; val: number } => x.val !== null);
    if (withPrices.length >= 2) {
      withPrices.sort((a, b) => a.val - b.val);
      if (withPrices[0].val !== withPrices[withPrices.length - 1].val) {
        insights.push(
          `• **Most Budget-Friendly:** **${withPrices[0].doc.title}** (${withPrices[0].doc.metadata.price})`
        );
        insights.push(
          `• **More Comprehensive / Premium:** **${withPrices[withPrices.length - 1].doc.title}** (${withPrices[withPrices.length - 1].doc.metadata.price})`
        );
      }
    }

    const withDurations = docsToCompare
      .map((d) => ({ doc: d, val: parseNumericValue(d.metadata.duration) }))
      .filter((x): x is { doc: KnowledgeDocument; val: number } => x.val !== null);
    if (withDurations.length >= 2) {
      withDurations.sort((a, b) => a.val - b.val);
      if (withDurations[0].val !== withDurations[withDurations.length - 1].val) {
        insights.push(
          `• **Shortest / Quickest Option:** **${withDurations[0].doc.title}** (${withDurations[0].doc.metadata.duration})`
        );
      }
    }

    const insightBlock =
      insights.length > 0
        ? `\n\n**Quick Comparison Summary:**\n${insights.join("\n")}`
        : "";

    return {
      role: "assistant",
      text:
        `**Side-by-Side Comparison (${docsToCompare.length} Options):**\n\n` +
        `${lines.join("\n")}` +
        `${insightBlock}\n\n` +
        `Which one fits your **budget, travel dates, or interests** best? Ask me by name for the full itinerary and inclusions!`,
      sources: docsToCompare.slice(0, 5).map((d) => ({
        title: d.title,
        category: d.category,
        url: d.url,
        price: d.metadata.price,
        duration: d.metadata.duration,
      })),
      confidence: 95,
    };
  }

  // 1b. Handle comparison & "which one is best" queries across packages/services
  const comparisonReply = handleComparisonOrBestQuery(trimmed, contextDoc, chatHistory);
  if (comparisonReply) {
    return comparisonReply;
  }

  // 2. Handle "what are the services?" / "all services" / "international services" queries
  if (/\binternational\s+services?\b/i.test(trimmed)) {
    return {
      role: "assistant",
      text:
        `**Trip Himalaya — International Services:**\n\n` +
        `• **International Visa Services & Processing** — tourist, student, visit & business visas\n` +
        `• **Foreign Work Permit & Employment Visa Services** — overseas work permits & documentation\n` +
        `• **International Air Ticketing** — worldwide flight bookings with competitive fares\n` +
        `• **International Tours & Holiday Packages** — Dubai, Thailand, Bali, Singapore, Europe & more\n` +
        `• **Travel Insurance & Legal Documentation** — international travel coverage, attestation & NOC\n\n` +
        `Ask me about any of these (for example, *"visa services"* or *"work permit"*) for requirements, fees, and booking steps.`,
      sources: [{ title: "All Services — Trip Himalaya", category: "Website Services", url: "/services" }],
      confidence: 100,
    };
  }
  if (isAllServicesQuery(trimmed)) {
    return handleAllServicesQuery();
  }

  // 3. Handle company / "About Trip Himalaya" queries
  if (isCompanyAboutQuery(trimmed)) {
    return handleCompanyAboutQuery();
  }

  // 4. Handle contact information queries (all contacts or specific field/department)
  if (isContactQuery(trimmed) && !isLeadOrInquiryIntent(trimmed)) {
    return handleContactQuery(trimmed);
  }

  // 5. Handle general overview queries for any website service in 2-3 concise paragraphs
  const matchedService = matchGeneralServiceOverview(trimmed);
  if (matchedService) {
    return formatServiceOverviewSummary(matchedService, trimmed);
  }

  // 6. Vague travel-planning questions -> ask a helpful travel-consultant clarifying question
  if (isVaguePlanningQuery(trimmed)) {
    return {
      role: "assistant",
      text:
        `I'd love to help you plan! To give you the best recommendation from our website, could you share a bit more?\n\n` +
        `• Are you looking for a **Tour Package, Himalayan Trek, Adventure Activity, Hotel, Vehicle Rental, or Visa / Work Permit**?\n` +
        `• Do you have a preferred **destination, number of days, or budget** in mind?`,
      confidence: 85,
    };
  }

  // 7. Follow-up resolution using chat history (only when user didn't name a new subject, or used a pronoun like "it"/"they")
  if (subjectTokens.length === 0 || (isFollowUpQuery(trimmed) && contextDoc)) {
    if (contextDoc) {
      return {
        role: "assistant",
        text: formatDetailedDoc(contextDoc, trimmed),
        sources: [
          {
            title: contextDoc.title,
            category: contextDoc.category,
            url: contextDoc.url,
            price: contextDoc.metadata.price,
            duration: contextDoc.metadata.duration,
          },
        ],
        leadDepartment: inferDepartmentFromQuery(trimmed, contextDoc),
        leadContext: `Inquiry about ${contextDoc.title}`,
        confidence: 100,
      };
    }

    if (subjectTokens.length === 0) {
      return {
        role: "assistant",
        text: pickVariant(trimmed, [
          `I'd be happy to help with that! Could you clarify which specific **tour, trek, hotel, vehicle, visa, or work permit** you're asking about?`,
          `Sure — just let me know which **package or service** you have in mind, and I'll share the exact details from our website?`,
        ]),
        confidence: 80,
      };
    }
  }

  const targetTypes = detectTargetSourceTypes(trimmed);
  const searchQuery = subjectTokens.length > 0 ? subjectTokens.join(" ") : trimmed;
  const hits: SearchHit[] = vectorDb.search(searchQuery, 6, targetTypes);

  // Ambiguous short query matching multiple distinct items (e.g. just "kathmandu" or "pokhara" or "australia")
  if (
    subjectTokens.length === 1 &&
    hits.length >= 2 &&
    hits[0].score >= MIN_CONFIDENCE_SCORE &&
    hits[1].score >= hits[0].score * 0.86 &&
    hits[0].doc.sourceType !== "service" &&
    hits[1].doc.sourceType !== "service" &&
    hits[0].doc.title !== hits[1].doc.title
  ) {
    const topChoices = hits.slice(0, 3);
    const listText = topChoices
      .map((h) => {
        const meta = [h.doc.metadata.price, h.doc.metadata.duration].filter(Boolean).join(" • ");
        return `• **${h.doc.title}** (${h.doc.category}${meta ? ` — ${meta}` : ""})`;
      })
      .join("\n");
    return {
      role: "assistant",
      text:
        `I found a few options related to **"${subjectTokens[0]}"** on our website:\n\n` +
        `${listText}\n\n` +
        `Which one would you like detailed information for?`,
      sources: topChoices.map((h) => ({
        title: h.doc.title,
        category: h.doc.category,
        url: h.doc.url,
        price: h.doc.metadata.price,
        duration: h.doc.metadata.duration,
      })),
      confidence: 90,
    };
  }

  // Prefer specific entity docs (package, hotel, vehicle, visa, etc.) over generic "service" overview docs when both match
  const specificHit = hits.find(
    (h) => h.doc.sourceType !== "service" && h.doc.sourceType !== "company_info" && h.score >= MIN_CONFIDENCE_SCORE
  );
  const topHit = specificHit || hits[0];
  const deptName = inferDepartmentFromQuery(trimmed, topHit?.doc);
  const team = getTeamInfo(deptName);

  // Explicit quote / inquiry / callback request
  if (isLeadOrInquiryIntent(trimmed)) {
    const contextSummary =
      topHit && topHit.score >= MIN_CONFIDENCE_SCORE
        ? `Regarding: ${topHit.doc.title}`
        : trimmed;

    return {
      role: "assistant",
      text:
        `Please contact our **${team.name}** directly for quotes and inquiries:\n` +
        `• **Phone / WhatsApp**: +977-${team.phone}\n` +
        `• **Email**: ${team.email}\n` +
        `• **Main Office**: ${OFFICIAL_CONTACT.address}`,
      showContactFallback: true,
      leadDepartment: team.name,
      leadContext: contextSummary,
      sources:
        topHit && topHit.score >= MIN_CONFIDENCE_SCORE
          ? [
            {
              title: topHit.doc.title,
              category: topHit.doc.category,
              url: topHit.doc.url,
              price: topHit.doc.metadata.price,
              duration: topHit.doc.metadata.duration,
            },
          ]
          : undefined,
    };
  }

  // Strict grounding check: require both minimum score and at least 1 matched query term
  if (!topHit || topHit.score < MIN_CONFIDENCE_SCORE || topHit.matchedTerms.length === 0) {
    return buildNotFoundResponse(trimmed, deptName);
  }

  // Check if query asks for full details or a specific sub-aspect / WH-question
  const asksSpecificAspect =
    /(full\s+detail|detail|elaborate|explain|not\s+includ|includ|inlcud|exclud|exlcud|highlight|heighlight|highligt|hilight|itinerar|itenar|itener|roadmap|schedule|faq|polic|tier|requirement|document|where|how\s+long|how\s+far|how\s+safe|how\s+difficult|how\s+expensive|how\s+affordable|how\s+comfortable|how\s+accessible|how\s+convenient|how\s+popular|how\s+crowded|how\s+beautiful|how\s+soon|how\s+early|how\s+late|how\s+often)/.test(
      normalizeText(trimmed)
    );

  const asksSpecificSubSection =
    /(not\s+includ|includ|inlcud|exclud|exlcud|highlight|heighlight|highligt|hilight|itinerar|itenar|itener|roadmap|schedule|faq|polic|requirement|document)/.test(
      normalizeText(trimmed)
    );

  // If user asks about a service/package/vehicle/hotel/visa/insurance (e.g. "price of toyata", "details about 4wd suv")
  // and multiple items of that same type match all specific terms, show all of them with their prices
  if (
    !asksSpecificSubSection &&
    topHit.doc.sourceType !== "service" &&
    topHit.doc.sourceType !== "company_info"
  ) {
    const queryLower = normalizeText(trimmed);
    const genericWords = new Set([
      "i", "need", "want", "give", "me", "the", "of", "for", "a", "an", "is", "are", "what",
      "price", "prices", "cost", "rate", "rates", "fee", "fees", "how", "much", "details",
      "detail", "info", "information", "vehicle", "vehicles", "package", "packages", "hotel",
      "hotels", "service", "services", "tour", "tours", "trek", "trekking", "show", "all",
      "list", "please", "can", "you", "tell", "about", "book", "booking", "available", "provide",
    ]);
    const entityTerms = queryLower
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !genericWords.has(w));

    const sameTypeDocs = vectorDb.getDocsByType(topHit.doc.sourceType);
    let matchedDocs =
      entityTerms.length > 0
        ? sameTypeDocs.filter((doc) => {
          const titleAndCat = `${doc.title} ${doc.category}`.toLowerCase();
          return entityTerms.every((term) => titleAndCat.includes(term));
        })
        : hits
          .filter((h) => h.doc.sourceType === topHit.doc.sourceType && h.score >= MIN_CONFIDENCE_SCORE)
          .map((h) => h.doc);

    if (matchedDocs.length <= 1 && entityTerms.length > 0) {
      const contentMatched = sameTypeDocs.filter((doc) => {
        const fullText = `${doc.title} ${doc.category} ${doc.content}`.toLowerCase();
        return entityTerms.every((term) => fullText.includes(term));
      });
      if (contentMatched.length > matchedDocs.length) {
        matchedDocs = contentMatched;
      }
    }

    if (matchedDocs.length > 1) {
      const normalizedQuery = normalizeText(trimmed);
      const exactFullTitleMatches = matchedDocs.filter((doc) => {
        const normTitle = normalizeText(doc.title);
        return normTitle.length >= 4 && normalizedQuery.includes(normTitle);
      });
      const longestExactMatch = exactFullTitleMatches.sort(
        (a, b) => normalizeText(b.title).length - normalizeText(a.title).length
      )[0];
      const maxOtherLen = matchedDocs
        .filter((d) => d.id !== longestExactMatch?.id)
        .reduce((max, d) => Math.max(max, normalizeText(d.title).length), 0);
      const hasUniqueLongestExactTitle =
        Boolean(longestExactMatch) &&
        normalizeText(longestExactMatch.title).length > maxOtherLen;

      if (!hasUniqueLongestExactTitle) {
        // Prioritize items that have an explicit price over "On Request"
        const sortedDocs = [...matchedDocs].sort((a, b) => {
          const aHasPrice = a.metadata.price && a.metadata.price !== "On Request" ? 1 : 0;
          const bHasPrice = b.metadata.price && b.metadata.price !== "On Request" ? 1 : 0;
          return bHasPrice - aHasPrice;
        });
        const displayDocs = sortedDocs.slice(0, 10);
        const listLines = displayDocs
          .map((doc) => {
            const priceLabel = doc.metadata.price || "On Request";
            const durationPart = doc.metadata.duration ? ` • ${doc.metadata.duration}` : "";
            return `• **${doc.title}** (${doc.category}) — **Price:** ${priceLabel}${durationPart}`;
          })
          .join("\n");

        return {
          role: "assistant",
          text:
            `I found **${matchedDocs.length}** matching options:\n\n` +
            `${listLines}\n\n` +
            `You can book any of these directly on our website using eSewa, Khalti, or Pay Later after logging in.`,
          sources: displayDocs.map((doc) => ({
            title: doc.title,
            category: doc.category,
            url: doc.url,
            price: doc.metadata.price,
            duration: doc.metadata.duration,
          })),
          suggestedActions: [
            {
              label: "Request Quote / Inquiry",
              type: "open_lead_form",
              value: team.name,
            },
            {
              label: "Ask on WhatsApp",
              type: "whatsapp",
              value: `Hello Trip Himalaya (${team.name})! I would like more details about: ${displayDocs.map((d) => d.title).join(", ")}`,
            },
          ],
          confidence: 95,
        };
      }
    }
  }

  // Return ONLY the top matching item so unrelated items (e.g. Tourist Visa when asking Student Visa) don't leak in
  const topDoc = topHit.doc;
  const bodyText = asksSpecificAspect
    ? formatDetailedDoc(topDoc, trimmed)
    : formatDocSummary(topDoc);

  const sources: SourceCitation[] = [
    {
      title: topDoc.title,
      category: topDoc.category,
      url: topDoc.url,
      price: topDoc.metadata.price,
      duration: topDoc.metadata.duration,
    },
  ];

  const suggestedActions: SuggestedAction[] = [
    {
      label: "Request Quote / Inquiry",
      type: "open_lead_form",
      value: team.name,
    },
    {
      label: "Ask on WhatsApp",
      type: "whatsapp",
      value: `Hello Trip Himalaya (${team.name})! I would like more details about: ${topDoc.title}`,
    },
  ];

  return {
    role: "assistant",
    text: bodyText,
    sources,
    suggestedActions,
    leadDepartment: team.name,
    leadContext: `Inquiry about ${topDoc.title}`,
    confidence: Math.round(Math.min(topHit.score, 1) * 100),
  };
}
