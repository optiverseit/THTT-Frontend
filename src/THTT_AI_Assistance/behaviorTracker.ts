import type { KnowledgeDocument, UserBehaviorProfile, VisitorType } from "./types";
import { vectorDb } from "./vectorDb";

const PATHS_STORAGE_KEY = "thtt_ai_visited_paths_v1";
const CLICKS_STORAGE_KEY = "thtt_ai_clicked_topics_v1";
const SEARCH_STORAGE_KEY = "thtt_ai_search_queries_v1";
const SEED_STORAGE_KEY = "thtt_ai_visitor_seed_v1";

const IGNORED_CLICK_LABELS = new Set([
  "home",
  "about",
  "services",
  "packages",
  "blog",
  "gallery",
  "contact",
  "login",
  "sign in",
  "register",
  "sign up",
  "logout",
  "book now",
  "get book",
  "view details",
  "read more",
  "learn more",
  "explore",
  "submit",
  "cancel",
  "close",
  "menu",
  "next",
  "prev",
  "previous",
  "npr",
  "usd",
  "eur",
  "inr",
  "ask thtt",
  "ask thtt ai assistance",
  "thtt assistance",
  "thtt ai assistance",
  "trip himalaya ai assistance",
  "open trip himalaya ai assistance",
  "ai assistance",
  "whatsapp",
]);

function isNoiseClickLabel(clean: string): boolean {
  const lower = clean.toLowerCase();
  if (IGNORED_CLICK_LABELS.has(lower)) return true;
  if (/^\d+$/.test(clean)) return true;
  if (/\b(ask\s+thtt|thtt\s*(ai\s*)?assistance|ai\s+assistance)\b/i.test(lower)) return true;
  return false;
}

function loadList(key: string): string[] {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveList(key: string, items: string[], maxItems = 20): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(items.slice(-maxItems)));
  } catch {
    // ignore storage quota errors
  }
}

function getVisitorSeed(): number {
  try {
    const existing = sessionStorage.getItem(SEED_STORAGE_KEY);
    if (existing) {
      const parsed = Number(existing);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    const fresh = Math.floor(Math.random() * 900_000) + (Date.now() % 99_999) + 1;
    sessionStorage.setItem(SEED_STORAGE_KEY, String(fresh));
    return fresh;
  } catch {
    return (Date.now() % 900_000) + 1;
  }
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function pickSeeded<T>(items: T[], rand: () => number): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rand() * items.length)];
}

function pathToLabel(path: string): string {
  if (path === "/" || !path) return "Home";
  const clean = path.split("?")[0].replace(/^\/+|\/+$/g, "");
  return clean
    .split("/")
    .map((seg) =>
      seg
        .replace(/-/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
    )
    .join(" › ");
}

function inferVisitorType(
  paths: string[],
  clickedTopics: string[],
  searchQueries: string[]
): {
  visitorType: VisitorType;
  primaryInterest: string;
} {
  const joined = [...paths, ...clickedTopics, ...searchQueries].join(" ").toLowerCase();

  if (/\btrek|everest|annapurna|langtang|manaslu|adventure|bungee|paragliding|rafting\b/.test(joined)) {
    return {
      visitorType: "Trekker & Adventure Seeker",
      primaryInterest: "Himalayan Trekking & Adventure",
    };
  }
  if (/\bvisa|work.?permit|documentation|embassy|passport\b/.test(joined)) {
    return {
      visitorType: "Visa & Work Permit Applicant",
      primaryInterest: "Visas, Work Permits & Documentation",
    };
  }
  if (/\bhotel|vehicle|car|jeep|bus|heli|helicopter|air.?ticket|flight\b/.test(joined)) {
    return {
      visitorType: "Hotel & Transport Booker",
      primaryInterest: "Hotels, Vehicles, Flights & Heli Services",
    };
  }
  if (/\binsurance|medical|evacuation\b/.test(joined)) {
    return {
      visitorType: "Travel Insurance Seeker",
      primaryInterest: "Travel & High-Altitude Insurance",
    };
  }
  if (/\btour|package|pokhara|chitwan|kathmandu|muktinath|holiday\b/.test(joined)) {
    return {
      visitorType: "Holiday & Tour Traveler",
      primaryInterest: "Tour & Holiday Packages",
    };
  }
  if (/\bblog|travel.?guide|gallery\b/.test(joined)) {
    return {
      visitorType: "Travel Researcher",
      primaryInterest: "Travel Guides & Stories",
    };
  }

  return {
    visitorType: "First-Time Visitor",
    primaryInterest: "General Travel & Packages",
  };
}

export function recordPageVisit(pathname: string): UserBehaviorProfile {
  const normalized = pathname || "/";
  const paths = loadList(PATHS_STORAGE_KEY);
  if (paths[paths.length - 1] !== normalized) {
    paths.push(normalized);
    saveList(PATHS_STORAGE_KEY, paths, 30);
  }
  return getBehaviorProfile();
}

export function recordUserClick(rawLabel: string): UserBehaviorProfile {
  const clean = rawLabel.replace(/\s+/g, " ").trim();
  const lower = clean.toLowerCase();
  if (clean.length >= 3 && clean.length <= 70 && !isNoiseClickLabel(clean)) {
    const clicks = loadList(CLICKS_STORAGE_KEY).filter((c) => c.toLowerCase() !== lower);
    clicks.push(clean);
    saveList(CLICKS_STORAGE_KEY, clicks, 15);
  }
  return getBehaviorProfile();
}

export function recordUserSearch(rawQuery: string): UserBehaviorProfile {
  const clean = rawQuery.replace(/\s+/g, " ").trim();
  const lower = clean.toLowerCase();
  if (clean.length >= 3 && clean.length <= 70) {
    const queries = loadList(SEARCH_STORAGE_KEY).filter((q) => q.toLowerCase() !== lower);
    queries.push(clean);
    saveList(SEARCH_STORAGE_KEY, queries, 15);
  }
  return getBehaviorProfile();
}

export function getBehaviorProfile(): UserBehaviorProfile {
  const paths = loadList(PATHS_STORAGE_KEY);
  const clickedTopics = loadList(CLICKS_STORAGE_KEY).filter((c) => !isNoiseClickLabel(c));
  const searchQueries = loadList(SEARCH_STORAGE_KEY);
  const uniquePaths = Array.from(new Set(paths));
  const otherPages = uniquePaths.filter((p) => p !== "/" && p !== "");
  const { visitorType, primaryInterest } = inferVisitorType(
    uniquePaths,
    clickedTopics,
    searchQueries
  );

  return {
    visitedPaths: uniquePaths,
    visitedLabels: uniquePaths.map(pathToLabel),
    hasVisitedOtherPages:
      otherPages.length > 0 || clickedTopics.length > 0 || searchQueries.length > 0,
    visitorType,
    primaryInterest,
    clickedTopics,
    searchQueries,
    visitorSeed: getVisitorSeed(),
    lastUpdated: Date.now(),
  };
}

function buildQuestionFromDoc(doc: KnowledgeDocument, rand: () => number): string {
  const title = doc.title.trim();
  switch (doc.category) {
    case "package": {
      const variants = [
        `What is the price and duration of ${title}?`,
        `What is included in ${title}?`,
        `Tell me about the itinerary for ${title}`,
      ];
      return pickSeeded(variants, rand) || variants[0];
    }
    case "visa": {
      const variants = [
        `What are the requirements for ${title}?`,
        `Tell me about ${title} processing time and fee`,
      ];
      return pickSeeded(variants, rand) || variants[0];
    }
    case "work_permit": {
      const variants = [
        `How can I apply for ${title}?`,
        `What documents are needed for ${title}?`,
      ];
      return pickSeeded(variants, rand) || variants[0];
    }
    case "hotel":
      return `What are the facilities and rates for ${title}?`;
    case "vehicle":
      return `What is the rental price and capacity of ${title}?`;
    case "insurance":
      return `What does ${title} cover?`;
    case "service":
    case "faq":
      return `Tell me about ${title}`;
    default:
      return `Can you give me information about ${title}?`;
  }
}

/**
 * Generates dynamic, non-predefined starter questions from live indexed website content,
 * seeded per visitor session so different first-time visitors see different questions.
 */
function buildDynamicStarterQuestions(seed: number): string[] {
  const rand = seededRandom(seed);
  const docs = vectorDb
    .getAllDocs()
    .filter((d) => d.title && d.title.trim().length > 3 && d.title.trim().length <= 60);

  const questions: string[] = [];
  const addUnique = (q: string) => {
    if (q && !questions.includes(q)) questions.push(q);
  };

  if (docs.length > 0) {
    const categoryBuckets: KnowledgeDocument["category"][] = [
      "package",
      "visa",
      "work_permit",
      "hotel",
      "vehicle",
      "insurance",
      "service",
      "faq",
    ];
    // Shuffle category order using visitor's unique session seed
    const shuffledCats = [...categoryBuckets].sort(() => rand() - 0.5);
    for (const cat of shuffledCats) {
      if (questions.length >= 5) break;
      const pool = docs.filter((d) => d.category === cat);
      const picked = pickSeeded(pool, rand);
      if (picked) {
        addUnique(buildQuestionFromDoc(picked, rand));
      }
    }

    // Fill remaining slots from any remaining live docs if fewer than 5 categories populated
    let guard = 0;
    while (questions.length < 5 && guard < 20) {
      guard++;
      const picked = pickSeeded(docs, rand);
      if (picked) addUnique(buildQuestionFromDoc(picked, rand));
    }
  }

  // Dynamic per-seed synthesis only while crawler hasn't finished initial load
  if (questions.length === 0) {
    const dynamicTopics = [
      "trekking in Nepal",
      "tour packages",
      "international visa services",
      "foreign work permits",
      "hotel booking",
      "vehicle rental",
      "helicopter charter",
      "travel insurance",
      "air ticketing",
    ];
    const frames = [
      (t: string) => `What options do you offer for ${t}?`,
      (t: string) => `How can I book ${t} with Trip Himalaya?`,
      (t: string) => `Tell me pricing and details for ${t}`,
    ];
    const shuffledTopics = [...dynamicTopics].sort(() => rand() - 0.5);
    for (const topic of shuffledTopics.slice(0, 5)) {
      const frame = pickSeeded(frames, rand) || frames[0];
      addUnique(frame(topic));
    }
  }

  return questions.slice(0, 5);
}

/**
 * Returns tailored suggested questions based on what the user clicked, searched,
 * and visited. For first-time visitors with no activity yet, dynamically samples
 * live website records using a per-visitor session seed (no static list).
 */
export function getSuggestedQuestions(profile: UserBehaviorProfile): string[] {
  const clicked = profile.clickedTopics ?? [];
  const searches = profile.searchQueries ?? [];
  const otherPages = profile.visitedPaths.filter((p) => p !== "/" && p !== "");

  if (clicked.length === 0 && searches.length === 0 && otherPages.length === 0) {
    return buildDynamicStarterQuestions(profile.visitorSeed ?? getVisitorSeed());
  }

  const questions: string[] = [];
  const addUnique = (q: string) => {
    if (q && !questions.includes(q)) questions.push(q);
  };

  // 1. Prioritize what the user actually searched for
  for (const q of [...searches].reverse().slice(0, 2)) {
    addUnique(`Tell me details, price, and options for "${q}"`);
  }

  // 2. Prioritize what the user actually clicked on
  for (const topic of [...clicked].reverse().slice(0, 2)) {
    addUnique(`Tell me full details and pricing for ${topic}`);
  }

  // 3. Add questions based on visited pages
  const joined = [...otherPages, ...clicked, ...searches].join(" ").toLowerCase();
  if (joined.includes("trek") || joined.includes("adventure")) {
    addUnique("Which trekking packages are available with price and duration?");
  }
  if (joined.includes("tour") || joined.includes("package")) {
    addUnique("Show me tour packages with prices and durations");
  }
  if (joined.includes("visa") || joined.includes("work-permit") || joined.includes("documentation")) {
    addUnique("Which countries do you provide visa & work permit services for?");
  }
  if (joined.includes("hotel")) {
    addUnique("Which hotels are available to book and what are their rates?");
  }
  if (joined.includes("vehicle")) {
    addUnique("What vehicles are available for rental and airport transfer?");
  }
  if (joined.includes("insurance")) {
    addUnique("What travel insurance plans do you offer?");
  }
  if (joined.includes("heli")) {
    addUnique("Tell me about your helicopter tour and charter services");
  }
  if (joined.includes("air-ticket")) {
    addUnique("How can I book domestic or international air tickets?");
  }

  // 4. Fill remaining slots up to 5 with live dynamic suggestions if needed
  if (questions.length < 5) {
    for (const dyn of buildDynamicStarterQuestions(profile.visitorSeed ?? getVisitorSeed())) {
      if (questions.length >= 5) break;
      addUnique(dyn);
    }
  }

  return questions.slice(0, 5);
}
