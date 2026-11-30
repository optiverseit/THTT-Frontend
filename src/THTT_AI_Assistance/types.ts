export type SourceType =
  | "package"
  | "category"
  | "service"
  | "hotel"
  | "vehicle"
  | "visa"
  | "insurance"
  | "work_permit"
  | "document"
  | "travel_guide"
  | "blog"
  | "gallery"
  | "cms_page"
  | "testimonial"
  | "company_info"
  | "live_dom";

export interface KnowledgeDocument {
  id: string;
  sourceType: SourceType;
  sourceId: string;
  title: string;
  category: string;
  url: string;
  content: string;
  keywords: string[];
  metadata: {
    price?: string;
    duration?: string;
    location?: string;
    type?: string;
    highlights?: string[];
    inclusions?: string[];
    exclusions?: string[];
    documents?: string[];
    department?: string;
    email?: string;
    phone?: string;
    [key: string]: unknown;
  };
  contentHash: string;
  updatedAt: number;
}

export interface VectorRecord {
  id: string;
  docId: string;
  /** Sparse TF-IDF / BM25 weighted term map */
  termWeights: Record<string, number>;
  /** Character n-gram weights for typo-tolerant semantic matching */
  ngramWeights: Record<string, number>;
  termNorm: number;
  ngramNorm: number;
}

export interface SearchHit {
  doc: KnowledgeDocument;
  score: number;
  matchedTerms: string[];
}

export interface SyncStatus {
  lastSyncAt: number | null;
  isSyncing: boolean;
  totalDocs: number;
  added: number;
  updated: number;
  deleted: number;
  unchanged: number;
  succeededSources: number;
  error?: string;
}

export type VisitorType =
  | "First-Time Visitor"
  | "Trekker & Adventure Seeker"
  | "Holiday & Tour Traveler"
  | "Visa & Work Permit Applicant"
  | "Hotel & Transport Booker"
  | "Travel Insurance Seeker"
  | "Travel Researcher";

export interface UserBehaviorProfile {
  visitedPaths: string[];
  visitedLabels: string[];
  hasVisitedOtherPages: boolean;
  visitorType: VisitorType;
  primaryInterest: string;
  clickedTopics?: string[];
  searchQueries?: string[];
  visitorSeed?: number;
  lastUpdated: number;
}

export interface SourceCitation {
  title: string;
  category: string;
  url: string;
  price?: string;
  duration?: string;
}

export interface SuggestedAction {
  label: string;
  type: "navigate" | "open_lead_form" | "whatsapp" | "ask";
  value: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  sources?: SourceCitation[];
  suggestedActions?: SuggestedAction[];
  showContactFallback?: boolean;
  showLeadForm?: boolean;
  leadDepartment?: string;
  leadContext?: string;
  confidence?: number;
  timestamp: number;
}
