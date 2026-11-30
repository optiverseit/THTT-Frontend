import type { UserBehaviorProfile, VisitorType } from "./types";

const STORAGE_KEY = "thtt_ai_visited_paths_v1";

function loadPaths(): string[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePaths(paths: string[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(paths.slice(-30)));
  } catch {
    // ignore storage quota errors
  }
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

function inferVisitorType(paths: string[]): {
  visitorType: VisitorType;
  primaryInterest: string;
} {
  const joined = paths.join(" ").toLowerCase();

  if (joined.includes("trek") || joined.includes("adventure")) {
    return {
      visitorType: "Trekker & Adventure Seeker",
      primaryInterest: "Himalayan Trekking & Adventure",
    };
  }
  if (joined.includes("visa") || joined.includes("work-permit") || joined.includes("documentation")) {
    return {
      visitorType: "Visa & Work Permit Applicant",
      primaryInterest: "Visas, Work Permits & Documentation",
    };
  }
  if (
    joined.includes("hotel") ||
    joined.includes("vehicle") ||
    joined.includes("heli") ||
    joined.includes("air-ticket")
  ) {
    return {
      visitorType: "Hotel & Transport Booker",
      primaryInterest: "Hotels, Vehicles, Flights & Heli Services",
    };
  }
  if (joined.includes("insurance")) {
    return {
      visitorType: "Travel Insurance Seeker",
      primaryInterest: "Travel & High-Altitude Insurance",
    };
  }
  if (joined.includes("tour") || joined.includes("package")) {
    return {
      visitorType: "Holiday & Tour Traveler",
      primaryInterest: "Tour & Holiday Packages",
    };
  }
  if (joined.includes("blog") || joined.includes("travel-guide") || joined.includes("gallery")) {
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
  const paths = loadPaths();
  if (paths[paths.length - 1] !== normalized) {
    paths.push(normalized);
    savePaths(paths);
  }
  return getBehaviorProfile();
}

export function getBehaviorProfile(): UserBehaviorProfile {
  const paths = loadPaths();
  const uniquePaths = Array.from(new Set(paths));
  const otherPages = uniquePaths.filter((p) => p !== "/" && p !== "");
  const { visitorType, primaryInterest } = inferVisitorType(uniquePaths);

  return {
    visitedPaths: uniquePaths,
    visitedLabels: uniquePaths.map(pathToLabel),
    hasVisitedOtherPages: otherPages.length > 0,
    visitorType,
    primaryInterest,
    lastUpdated: Date.now(),
  };
}

/**
 * Returns tailored suggested questions based on visited pages.
 * If the user has not visited any other pages, returns predefined starter questions.
 */
export function getSuggestedQuestions(profile: UserBehaviorProfile): string[] {
  if (!profile.hasVisitedOtherPages) {
    return [
      "What are your best tour and trek packages?",
      "What are the prices and durations of packages?",
      "How do I book a package on this website?",
      "What visa and work permit services do you offer?",
      "What is your office address and contact email?",
    ];
  }

  const questions: string[] = [];
  const joined = profile.visitedPaths.join(" ").toLowerCase();

  if (joined.includes("trek") || joined.includes("adventure")) {
    questions.push("Which trekking packages are available with price and duration?");
    questions.push("What is included in your Himalayan trekking packages?");
  }
  if (joined.includes("tour") || joined.includes("package")) {
    questions.push("Show me tour packages with prices and durations");
    questions.push("How do I book a tour package and what payment methods work?");
  }
  if (joined.includes("visa") || joined.includes("work-permit") || joined.includes("documentation")) {
    questions.push("Which countries do you provide visa & work permit services for?");
    questions.push("What documents are required for visa or work permit?");
  }
  if (joined.includes("hotel")) {
    questions.push("Which hotels are available to book and what are their rates?");
  }
  if (joined.includes("vehicle")) {
    questions.push("What vehicles are available for rental and airport transfer?");
  }
  if (joined.includes("insurance")) {
    questions.push("What travel insurance plans do you offer?");
  }
  if (joined.includes("heli")) {
    questions.push("Tell me about your helicopter tour and charter services");
  }
  if (joined.includes("air-ticket")) {
    questions.push("How can I book domestic or international air tickets?");
  }

  // Fill up to 4-5 helpful questions
  const fallbacks = [
    "How do I book and pay on Trip Himalaya?",
    "I want a custom quote / submit an inquiry",
    "What are your contact details and office location?",
  ];

  for (const fb of fallbacks) {
    if (questions.length >= 5) break;
    if (!questions.includes(fb)) questions.push(fb);
  }

  return questions.slice(0, 5);
}
