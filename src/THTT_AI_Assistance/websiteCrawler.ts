import {
  getAllDocuments,
  getAllVehicles,
  getAssistantIndex,
  getBlogs,
  getCategories,
  getCountries,
  getGalleries,
  getGroupedWorkPermitCountries,
  getHotelById,
  getHotels,
  getInsuranceDocumentRequirementsByPlan,
  getInsuranceInformationByPlan,
  getInsurancePlans,
  getInsurancePricingTiersByPlan,
  getPackageById,
  getPackageExclusions,
  getPackageFaqs,
  getPackageHighlights,
  getPackageInclusions,
  getPackageItineraries,
  getPackagePricingTiers,
  getPackagePublicPolicies,
  getPackages,
  getPackagesByCategory,
  getPages,
  getPublicWorkPermitHighlights,
  getTravelGuides,
  getVehicleById,
  getVisaCategories,
  getVisaPublicDocumentRequirements,
  getVisaPublicInformation,
  getVisaPublicPricingTiers,
  getWorkPermitCountryInformation,
  getWorkPermitDocumentRequirements,
} from "../api/BackendApi";
import { TEAMS_DATA } from "../utils/teamDirectory";
import { getPackageUrl } from "../utils/slugUtils";
import type { KnowledgeDocument, SourceType, SyncStatus } from "./types";
import { hashContent, vectorDb } from "./vectorDb";

const AUTO_SYNC_INTERVAL_MS = 3_600_000; // Check website every 1 hour for inserts/updates/deletes
const VISIBILITY_SYNC_COOLDOWN_MS = 3_600_000; // Minimum 1 hour between tab-focus / reload syncs

function stripHtml(raw: unknown): string {
  if (!raw) return "";
  return String(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function extractRecords(res: any): any[] {
  const payload = res?.data?.data ?? res?.data;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(res?.data?.records)) return res.data.records;
  if (Array.isArray(res?.data?.highlights)) return res.data.highlights;
  if (Array.isArray(res?.data?.itineraries)) return res.data.itineraries;
  if (Array.isArray(res?.data?.inclusions)) return res.data.inclusions;
  if (Array.isArray(res?.data?.exclusions)) return res.data.exclusions;
  if (Array.isArray(res?.data?.faqs)) return res.data.faqs;
  return [];
}

function makeDoc(
  partial: Omit<KnowledgeDocument, "contentHash" | "updatedAt">
): KnowledgeDocument {
  const hashInput = JSON.stringify({
    title: partial.title,
    category: partial.category,
    url: partial.url,
    content: partial.content,
    keywords: partial.keywords,
    metadata: partial.metadata,
  });
  return {
    ...partial,
    contentHash: hashContent(hashInput),
    updatedAt: Date.now(),
  };
}

function buildStaticWebsiteDocs(): KnowledgeDocument[] {
  const docs: KnowledgeDocument[] = [];

  // Official Company & Contact Information (from website Footer, Header, About, Contact)
  docs.push(
    makeDoc({
      id: "company_info:overview",
      sourceType: "company_info",
      sourceId: "overview",
      title: "Trip Himalaya Tours and Travels Pvt. Ltd. — Official Company & Contact Details",
      category: "Company & Contact",
      url: "/contact",
      content:
        "Trip Himalaya Tours and Travels Pvt. Ltd. (established October 22, 2024) is an authorized premier travel agency and trekking operator located at Ward No. 9, Shambhu Marg, Road No. 04, Airport, Kathmandu, Nepal. Official Website: https://triphimalaya.com.np. Direct Phone & WhatsApp: +977-9851420882. Landline: 01-5922697. Official Email: triphimalayatt@gmail.com. Government Registration No: 354065/81/82. PAN / VAT No: 621233773. Tourism Operating License No: 4584/082/83. We provide 24/7 travel consultation, tour packages, Himalayan trekking, international & domestic air ticketing, hotel booking, visa services, work permits, travel insurance, vehicle rental, helicopter services, and documentation.",
      keywords: [
        "contact", "phone", "email", "whatsapp", "address", "office", "kathmandu",
        "airport", "registration", "pan", "license", "about", "support", "help",
      ],
      metadata: {
        phone: "+977-9851420882",
        email: "triphimalayatt@gmail.com",
        department: "Customer Support Team",
      },
    })
  );

  // Booking & Payment Process on this Website
  docs.push(
    makeDoc({
      id: "company_info:booking_payment",
      sourceType: "company_info",
      sourceId: "booking_payment",
      title: "How to Book Packages & Services — Login, Booking Form & Payment Methods",
      category: "Booking & Payments",
      url: "/packages",
      content:
        "To book any tour, trek, hotel, vehicle, visa, insurance, or work permit on Trip Himalaya: 1) Log in or register an account (email, phone, or Google Login). 2) Click 'Get Book' or 'Book Now' on any package or service card. 3) Fill out the booking form with travel date, number of travelers, and traveler details. 4) Choose a payment method: eSewa, Khalti, or Pay Later (bank/office confirmation). Currency switcher supports NPR, USD, and INR. All bookings can be tracked in your Dashboard (/dashboard/booking).",
      keywords: [
        "book", "booking", "how to book", "login", "payment", "esewa", "khalti",
        "pay later", "currency", "npr", "usd", "inr", "dashboard", "reserve",
      ],
      metadata: {
        department: "Tours & Holidays Team",
      },
    })
  );

  // Core Website Services Directory
  const servicesList = [
    {
      slug: "air-ticket",
      title: "Air Ticketing (Domestic & International Flights)",
      desc: "Domestic mountain & city flights in Nepal (Kathmandu, Pokhara, Lukla, Bharatpur, Biratnagar) and worldwide international air ticketing with competitive fares and instant support.",
      dept: "Air Ticketing Team",
    },
    {
      slug: "tours",
      title: "Tours & Holiday Packages (Domestic & International)",
      desc: "Curated Nepal cultural, heritage, wildlife, and pilgrimage tours (Kathmandu, Pokhara, Chitwan, Lumbini, Muktinath) plus international holiday packages (Dubai, Thailand, Bali, Singapore, Europe).",
      dept: "Tours & Holidays Team",
    },
    {
      slug: "trekking",
      title: "Himalayan Trekking & Expeditions",
      desc: "Guided Himalayan trekking packages including Everest Base Camp (EBC), Annapurna Base Camp (ABC), Annapurna Circuit, Langtang Valley, Mardi Himal, Manaslu, and Upper Mustang with licensed guides and permits.",
      dept: "Trekking & Adventure Team",
    },
    {
      slug: "adventure-activities",
      title: "Adventure Activities in Nepal",
      desc: "Thrilling adventure experiences including paragliding in Pokhara, bungee jumping, white-water river rafting, zip-lining, ultralight flights, and jungle safaris.",
      dept: "Trekking & Adventure Team",
    },
    {
      slug: "hotel-booking",
      title: "Hotel Booking & Resort Reservations",
      desc: "Verified hotels, boutique stays, and luxury resorts across Kathmandu, Pokhara, Chitwan, Nagarkot, Lumbini, and international destinations with instant booking.",
      dept: "Hotel Booking Team",
    },
    {
      slug: "visa-services",
      title: "International Visa Services & Processing",
      desc: "Complete tourist, visit, business, and transit visa assistance with document checklist, application filing, appointment scheduling, and embassy guidance.",
      dept: "Visa & Documentation Team",
    },
    {
      slug: "travel-insurance",
      title: "Travel & High-Altitude Trekking Insurance",
      desc: "Comprehensive travel insurance plans covering medical emergencies, high-altitude helicopter evacuation, trip cancellation, and baggage protection.",
      dept: "Travel Insurance Team",
    },
    {
      slug: "vehicle-rental",
      title: "Vehicle Rental & Airport Transfers",
      desc: "Private Car, 4WD Scorpio Jeep, Toyota Hiace, Coaster, Tourist Bus rentals, and Kathmandu Airport pickup/drop-off across Nepal.",
      dept: "Vehicle Rental Team",
    },
    {
      slug: "heli-services",
      title: "Helicopter Tours, Charter & Rescue Services",
      desc: "Everest Base Camp helicopter landing tours, Annapurna Base Camp heli tours, Muktinath & Gosainkunda heli darshan, and emergency medical evacuation charters.",
      dept: "Heli Services Team",
    },
  ];

  for (const svc of servicesList) {
    const team = TEAMS_DATA[svc.dept];
    docs.push(
      makeDoc({
        id: `service:${svc.slug}`,
        sourceType: "service",
        sourceId: svc.slug,
        title: svc.title,
        category: "Website Services",
        url: `/service/${svc.slug}`,
        content: `${svc.title}. ${svc.desc} Dedicated Team: ${team?.name || svc.dept}, Phone: ${team?.phone || "9851420882"}, Email: ${team?.email || "triphimalayatt@gmail.com"}.`,
        keywords: [svc.slug.replace(/-/g, " "), svc.title, "service", svc.dept],
        metadata: {
          department: team?.name || svc.dept,
          phone: team?.phone,
          email: team?.email,
        },
      })
    );
  }

  // Work Permit & Documentation Portal Entries
  docs.push(
    makeDoc({
      id: "service:work-permit",
      sourceType: "service",
      sourceId: "work-permit",
      title: "Foreign Work Permit & Employment Visa Services",
      category: "Work Permit",
      url: "/work-permit",
      content:
        "Trip Himalaya provides country-wise work permit processing, fee tiers, document requirements, and online work permit application submission. Visit /work-permit to explore available countries and permit types.",
      keywords: ["work permit", "employment visa", "abroad job", "permit requirements"],
      metadata: {
        department: "Visa & Documentation Team",
        phone: "9851420882",
        email: "dev.triphimalayatt@gmail.com",
      },
    })
  );

  docs.push(
    makeDoc({
      id: "service:documentation",
      sourceType: "service",
      sourceId: "documentation",
      title: "Travel & Legal Documentation Services",
      category: "Documentation",
      url: "/documentation",
      content:
        "Complete travel documentation support including passport guidance, notarization, attestation, NOC, and visa paperwork checklists at /documentation.",
      keywords: ["documentation", "documents", "attestation", "passport", "paperwork"],
      metadata: {
        department: "Visa & Documentation Team",
        phone: "9851420882",
        email: "dev.triphimalayatt@gmail.com",
      },
    })
  );

  return docs;
}

/**
 * Crawls all live website APIs in parallel and syncs changes to the Vector DB.
 */
const extractVehicleCrawlerInfo = (v: any) => {
  const rrvList: any[] = Array.isArray(v?.rental_route_vehicles) ? v.rental_route_vehicles : [];
  const activeRentals = rrvList
    .filter((r) => r?.rental && (!r.status || r.status === "ACTIVE") && (!r.rental.status || r.rental.status === "ACTIVE"))
    .map((r) => r.rental);
  const activeRoutes = rrvList
    .filter((r) => r?.route && (!r.status || r.status === "ACTIVE") && (!r.route.status || r.route.status === "ACTIVE"));

  const isRegularRoute = activeRoutes.length > 0 && activeRentals.length === 0;

  // Resolve price from top-level, rental, route, or seats[]
  const candidatePrices: number[] = [];
  const topPrice = Number(String(v?.price_per_day || v?.price || 0).replace(/[^0-9.]/g, ""));
  if (!Number.isNaN(topPrice) && topPrice > 0) candidatePrices.push(topPrice);

  activeRentals.forEach((rental) => {
    const p = Number(String(rental?.price || 0).replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(p) && p > 0) candidatePrices.push(p);
  });

  activeRoutes.forEach((rrv) => {
    const rp = Number(String(rrv?.route?.price ?? rrv?.price ?? 0).replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(rp) && rp > 0) candidatePrices.push(rp);
    if (Array.isArray(rrv?.seats)) {
      rrv.seats.forEach((s: any) => {
        const sp = Number(String(s?.price || 0).replace(/[^0-9.]/g, ""));
        if (!Number.isNaN(sp) && sp > 0) candidatePrices.push(sp);
      });
    }
  });

  const minPrice = candidatePrices.length > 0 ? Math.min(...candidatePrices) : 0;
  const priceStr =
    minPrice > 0
      ? `NPR ${minPrice.toLocaleString("en-US")}${isRegularRoute ? " / person" : " / day"}`
      : "On Request";

  const routeLabels = [
    ...activeRentals.map((r) => `${r.from_location || ""} to ${r.to_location || ""}`.trim()),
    ...activeRoutes.map((rrv) => `${rrv.route?.from_location || ""} to ${rrv.route?.to_location || ""}`.trim()),
  ].filter((lbl) => lbl && lbl !== "to");

  const scheduleLabels = activeRoutes
    .map((rrv) =>
      rrv.route?.start_time && rrv.route?.end_time
        ? `${rrv.route.start_time} - ${rrv.route.end_time}`
        : ""
    )
    .filter(Boolean);

  const dateLabels = [
    ...activeRentals.map((r) =>
      r.available_from && r.available_to ? `${r.available_from} to ${r.available_to}` : ""
    ),
    ...activeRoutes.map((rrv) =>
      rrv.route?.available_from && rrv.route?.available_to
        ? `${rrv.route.available_from} to ${rrv.route.available_to}`
        : ""
    ),
  ].filter(Boolean);

  return {
    isRegularRoute,
    priceStr,
    category: isRegularRoute ? "Regular Route Vehicle" : "Vehicle Rental",
    url: isRegularRoute ? "/service/vehicle_service_regular_route" : "/service/vehicle_service_rental",
    routeText: routeLabels.length > 0 ? `Routes: ${routeLabels.join(", ")}.` : "",
    scheduleText: scheduleLabels.length > 0 ? `Schedule: ${scheduleLabels.join(", ")}.` : "",
    datesText: dateLabels.length > 0 ? `Available Dates: ${dateLabels.join(", ")}.` : "",
    luggageText:
      v?.bags_per_person || v?.max_luggage_kg
        ? `Luggage: ${v.bags_per_person ? `${v.bags_per_person} bags/person` : ""}${v.bags_per_person && v.max_luggage_kg ? ", " : ""}${v.max_luggage_kg ? `max ${parseFloat(String(v.max_luggage_kg))} kg` : ""}.`
        : "",
  };
};

class WebsiteCrawler {
  // Paused by user request: set to true when background API crawling should run automatically.
  private readonly autoCrawlEnabled = false;
  private isSyncing = false;
  private activeSyncPromise: Promise<SyncStatus> | null = null;
  private activePhase1Promise: Promise<void> | null = null;
  private timerId: number | null = null;
  private listeners = new Set<(status: SyncStatus) => void>();
  private lastStatus: SyncStatus = {
    lastSyncAt: null,
    isSyncing: false,
    totalDocs: 0,
    added: 0,
    updated: 0,
    deleted: 0,
    unchanged: 0,
    succeededSources: 0,
  };

  subscribe(listener: (status: SyncStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.lastStatus);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(partial: Partial<SyncStatus>): void {
    this.lastStatus = { ...this.lastStatus, ...partial };
    for (const fn of this.listeners) {
      fn(this.lastStatus);
    }
  }

  getStatus(): SyncStatus {
    return this.lastStatus;
  }

  async initialize(): Promise<void> {
    const cached = await vectorDb.loadFromCache();
    if (cached.count === 0) {
      // Seed static company & service docs immediately (< 1ms) so DB is never empty
      await vectorDb.syncDocuments(buildStaticWebsiteDocs(), new Set());
    }
    const stats = vectorDb.getStats();
    this.emit({
      totalDocs: stats.totalDocs,
      lastSyncAt: cached.lastSyncAt,
    });
    if (this.autoCrawlEnabled) {
      const cachedVehicles = vectorDb.getDocsByType("vehicle");
      const hasStaleVehicleCache = cachedVehicles.some(
        (doc) => doc.url?.startsWith("/vehicles/") || doc.metadata?.price === "On Request"
      );
      const hasSyncedPackages = vectorDb.getDocsByType("package").length > 0;
      // Skip immediate crawl only if cache is fresh (< 1 hr old) AND actually contains synced backend packages
      const isCacheFresh =
        !hasStaleVehicleCache &&
        hasSyncedPackages &&
        cached.count > 12 &&
        cached.lastSyncAt &&
        Date.now() - cached.lastSyncAt < VISIBILITY_SYNC_COOLDOWN_MS;
      if (!isCacheFresh) {
        void this.syncNow(hasStaleVehicleCache);
      }
      this.startAutoSync();
    }
  }

  /** Ensures at least Phase-1 list data has populated the Vector DB before answering */
  async ensureReady(): Promise<void> {
    if (!this.autoCrawlEnabled) return;
    if (vectorDb.getDocsByType("package").length > 0) return;
    try {
      if (this.activePhase1Promise) {
        await Promise.race([
          this.activePhase1Promise.catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, 3500)),
        ]);
        return;
      }
      if (this.activeSyncPromise) {
        await Promise.race([
          this.activeSyncPromise.catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, 3500)),
        ]);
        return;
      }
      const p = this.syncNow(false).catch(() => this.getStatus());
      await Promise.race([
        (this.activePhase1Promise || p).catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 3500)),
      ]);
    } catch {
      // Never block answering on transient crawler errors
    }
  }

  startAutoSync(): void {
    if (!this.autoCrawlEnabled || this.timerId !== null || typeof window === "undefined") return;
    this.timerId = window.setInterval(() => {
      void this.syncNow(false);
    }, AUTO_SYNC_INTERVAL_MS);

    window.addEventListener("visibilitychange", this.handleVisibilityChange);
  }

  stopAutoSync(): void {
    if (this.timerId !== null && typeof window !== "undefined") {
      window.clearInterval(this.timerId);
      this.timerId = null;
      window.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  private handleVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      const last = this.lastStatus.lastSyncAt || 0;
      if (Date.now() - last > VISIBILITY_SYNC_COOLDOWN_MS) {
        void this.syncNow(false);
      }
    }
  };

  /**
   * Captures visible headings/paragraphs from the currently visited page DOM
   * so any newly added static or CMS text on any route is also searchable.
   */
  indexCurrentPageDom(pathname: string): void {
    if (typeof document === "undefined" || pathname.startsWith("/login") || pathname.startsWith("/register")) {
      return;
    }
    const container = document.querySelector("main") || document.body;
    if (!container) return;

    // Clone and strip header/footer/chat-widget/pricing-sidebar so only actual page content is indexed
    const clone = container.cloneNode(true) as HTMLElement;
    clone
      .querySelectorAll("header, footer, nav, [role='dialog'], script, style, noscript, iframe, svg, button, select, input, textarea")
      .forEach((el) => el.remove());

    // Walk text nodes and join with spaces so adjacent elements never mash words together
    const parts: string[] = [];
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const t = (node.nodeValue || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (t) parts.push(t);
    }

    const cleaned = parts
      .join(" ")
      .replace(/\s+([.,!?;:])/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 5000);

    if (cleaned.length < 80) return;

    const pageTitle = document.title || `Trip Himalaya — ${pathname}`;
    const doc = makeDoc({
      id: `live_dom:${pathname}`,
      sourceType: "live_dom",
      sourceId: pathname,
      title: pageTitle,
      category: "Website Page Content",
      url: pathname,
      content: cleaned,
      keywords: [pathname.replace(/\//g, " ").trim(), pageTitle],
      metadata: {},
    });

    // Only upsert this single DOM doc without deleting other live_dom routes
    void vectorDb.syncDocuments([doc], new Set());
  }

  async syncNow(forceFullDetails = false): Promise<SyncStatus> {
    if (this.isSyncing && this.activeSyncPromise) return this.activeSyncPromise;
    this.isSyncing = true;
    this.emit({ isSyncing: true, error: undefined });

    const run = async (): Promise<SyncStatus> => {
    // Prefer single server-side cached index endpoint (/api/assistant/index)
    try {
      const serverRes = await getAssistantIndex(forceFullDetails);
      const serverPayload = serverRes?.data?.data;
      if (Array.isArray(serverPayload?.docs) && serverPayload.docs.length > 0) {
        const staticDocs = buildStaticWebsiteDocs();
        const serverDocs: KnowledgeDocument[] = serverPayload.docs.map((d: any) =>
          makeDoc({
            id: String(d.id),
            sourceType: d.sourceType,
            sourceId: String(d.sourceId || d.id),
            title: String(d.title || ""),
            category: String(d.category || ""),
            url: String(d.url || "/"),
            content: String(d.content || ""),
            keywords: Array.isArray(d.keywords) ? d.keywords : [],
            metadata: d.metadata && typeof d.metadata === "object" ? d.metadata : {},
          })
        );
        const allServerDocs = [...staticDocs, ...serverDocs];
        const serverSources = new Set<SourceType>([
          "company_info",
          "service",
          ...(Array.isArray(serverPayload.sources) ? serverPayload.sources : []),
        ]);
        const result = await vectorDb.syncDocuments(allServerDocs, serverSources);
        const stats = vectorDb.getStats();
        this.emit({
          isSyncing: false,
          lastSyncAt: Date.now(),
          totalDocs: stats.totalDocs,
          added: result.added,
          updated: result.updated,
          deleted: result.deleted,
          error: undefined,
        });
        return this.lastStatus;
      }
    } catch {
      // Fallback to client-side crawl if server endpoint is not yet deployed
    }

    const existingDocsMap = new Map(vectorDb.getAllDocs().map((d) => [d.id, d]));
    const fetchedDocs: KnowledgeDocument[] = [...buildStaticWebsiteDocs()];
    const succeededSources = new Set<SourceType>(["company_info", "service"]);

    try {
      const [
        packagesRes,
        toursCatRes,
        trekCatRes,
        adventureCatRes,
        categoriesRes,
        hotelsRes,
        vehiclesRes,
        visaRes,
        insuranceRes,
        workPermitGroupedRes,
        countriesRes,
        documentsRes,
        guidesRes,
        blogsRes,
        galleriesRes,
        pagesRes,
      ] = await Promise.allSettled([
        getPackages({ per_page: 100 }),
        getPackagesByCategory("Tours", 1),
        getPackagesByCategory("Trekking", 1),
        getPackagesByCategory("Adventure Activities", 1),
        getCategories(),
        getHotels(),
        getAllVehicles(),
        getVisaCategories(),
        getInsurancePlans(),
        getGroupedWorkPermitCountries(),
        getCountries(),
        getAllDocuments(),
        getTravelGuides(),
        getBlogs({ page: 1 }),
        getGalleries(1),
        getPages(1, 100),
      ]);

      // 1. Packages (Tours, Treks, Adventure, etc.)
      const pkgSources = [packagesRes, toursCatRes, trekCatRes, adventureCatRes];
      const seenPkgIds = new Set<string>();
      const rawPackages: any[] = [];
      for (const pkgResult of pkgSources) {
        if (pkgResult.status !== "fulfilled") continue;
        succeededSources.add("package");
        for (const pkg of extractRecords(pkgResult.value)) {
          if (!pkg?.id) continue;
          const pkgKey = String(pkg.id);
          if (seenPkgIds.has(pkgKey)) continue;
          seenPkgIds.add(pkgKey);
          rawPackages.push(pkg);
        }
      }

      // PHASE 1 COMMIT: Immediately index all list-level packages, hotels, vehicles, visas, insurance, work permits & documents
      // so the AI Assistant is ready in ~1-2s without waiting for 100+ per-item detail API calls!
      const phase1Docs: KnowledgeDocument[] = [...buildStaticWebsiteDocs()];
      const phase1Sources = new Set<SourceType>(["company_info", "service"]);
      if (succeededSources.has("package")) phase1Sources.add("package");
      for (const pkg of rawPackages) {
        const cachedDoc = existingDocsMap.get(`package:${pkg.id}`);
        if (cachedDoc && !forceFullDetails) {
          phase1Docs.push(cachedDoc);
          continue;
        }
        const desc = stripHtml(pkg.description || pkg.short_description || pkg.overview || pkg.summary);
        const priceStr = pkg.price ? `NPR ${pkg.price}` : "On Request";
        const durationStr = pkg.duration || "";
        const locationStr = pkg.location || "";
        const categoryLabel = pkg.category?.name || pkg.category || pkg.type || "Package";
        phase1Docs.push(
          makeDoc({
            id: `package:${pkg.id}`,
            sourceType: "package",
            sourceId: String(pkg.id),
            title: pkg.title || pkg.name || `Package #${pkg.id}`,
            category: String(categoryLabel),
            url: getPackageUrl(pkg),
            content: [
              pkg.title,
              desc,
              categoryLabel ? `Category: ${categoryLabel}.` : "",
              locationStr ? `Location: ${locationStr}.` : "",
              durationStr ? `Duration: ${durationStr}.` : "",
              `Starting Price: ${priceStr}.`,
            ]
              .filter(Boolean)
              .join(" "),
            keywords: [pkg.title || "", String(categoryLabel), locationStr, durationStr, pkg.type || ""].filter(Boolean),
            metadata: {
              price: priceStr,
              duration: durationStr,
              location: locationStr,
              type: pkg.type,
              department: String(pkg.type || "").toLowerCase().includes("trek")
                ? "Trekking & Adventure Team"
                : "Tours & Holidays Team",
            },
          })
        );
      }
      if (hotelsRes.status === "fulfilled") {
        phase1Sources.add("hotel");
        for (const h of extractRecords(hotelsRes.value)) {
          if (!h?.id) continue;
          const cachedDoc = existingDocsMap.get(`hotel:${h.id}`);
          if (cachedDoc && !forceFullDetails) {
            phase1Docs.push(cachedDoc);
            continue;
          }
          const priceStr = h.price_per_night || h.price ? `NPR ${h.price_per_night || h.price}` : "On Request";
          const locationStr = h.location || h.city || h.address || "";
          phase1Docs.push(
            makeDoc({
              id: `hotel:${h.id}`,
              sourceType: "hotel",
              sourceId: String(h.id),
              title: h.name || h.title || `Hotel #${h.id}`,
              category: "Hotel Booking",
              url: `/hotels/${h.id}`,
              content: [h.name || h.title, stripHtml(h.description || h.overview), locationStr ? `Location: ${locationStr}.` : "", `Price: ${priceStr}.`]
                .filter(Boolean)
                .join(" "),
              keywords: ["hotel", h.name || "", locationStr].filter(Boolean),
              metadata: { price: priceStr, location: locationStr, department: "Hotel Booking Team" },
            })
          );
        }
      }
      if (vehiclesRes.status === "fulfilled") {
        phase1Sources.add("vehicle");
        for (const v of extractRecords(vehiclesRes.value)) {
          if (!v?.id) continue;
          const vInfo = extractVehicleCrawlerInfo(v);
          const cachedDoc = existingDocsMap.get(`vehicle:${v.id}`);
          if (
            cachedDoc &&
            !forceFullDetails &&
            cachedDoc.metadata?.price === vInfo.priceStr &&
            cachedDoc.category === vInfo.category &&
            cachedDoc.url === vInfo.url
          ) {
            phase1Docs.push(cachedDoc);
            continue;
          }
          phase1Docs.push(
            makeDoc({
              id: `vehicle:${v.id}`,
              sourceType: "vehicle",
              sourceId: String(v.id),
              title: v.name || v.title || v.vehicle_type || `Vehicle #${v.id}`,
              category: vInfo.category,
              url: vInfo.url,
              content: [
                v.name || v.title,
                stripHtml(v.description),
                `Type: ${v.vehicle_type || v.type || "Vehicle"}.`,
                v.fuel_type ? `Fuel: ${v.fuel_type}.` : "",
                v.capacity ? `Total Seats: ${v.capacity}.` : "",
                vInfo.routeText,
                vInfo.scheduleText,
                vInfo.datesText,
                vInfo.luggageText,
                `Price: ${vInfo.priceStr}.`,
              ]
                .filter(Boolean)
                .join(" "),
              keywords: [
                "vehicle",
                vInfo.isRegularRoute ? "regular route" : "rental",
                v.name || "",
                v.vehicle_type || "",
                v.fuel_type || "",
              ].filter(Boolean),
              metadata: { price: vInfo.priceStr, department: "Vehicle Rental Team" },
            })
          );
        }
      }
      if (visaRes.status === "fulfilled") {
        phase1Sources.add("visa");
        for (const visa of extractRecords(visaRes.value)) {
          if (!visa?.id) continue;
          const cachedDoc = existingDocsMap.get(`visa:${visa.id}`);
          if (cachedDoc && !forceFullDetails) {
            phase1Docs.push(cachedDoc);
            continue;
          }
          const rawTitle = visa.country_name || visa.name || visa.title || `Visa #${visa.id}`;
          const title = /visa/i.test(rawTitle) ? rawTitle : `${rawTitle} Visa`;
          phase1Docs.push(
            makeDoc({
              id: `visa:${visa.id}`,
              sourceType: "visa",
              sourceId: String(visa.id),
              title,
              category: "Visa Services",
              url: `/visa/${visa.id}`,
              content: [title, stripHtml(visa.description)].filter(Boolean).join(" "),
              keywords: ["visa", title].filter(Boolean),
              metadata: { duration: visa.processing_time, department: "Visa & Documentation Team" },
            })
          );
        }
      }
      await vectorDb.syncDocuments(phase1Docs, phase1Sources);
      this.emit({ totalDocs: vectorDb.getStats().totalDocs });

      // Enrich packages ONLY when new, changed on list, or forced (prevents heavy per-item API calls on every cycle)
      const needsPkgEnrich = (pkg: any): boolean => {
        if (forceFullDetails) return true;
        const cached = existingDocsMap.get(`package:${pkg.id}`);
        if (!cached) return true;
        const listPrice = pkg.price ? `NPR ${pkg.price}` : "On Request";
        const listTitle = pkg.title || pkg.name || `Package #${pkg.id}`;
        return cached.title !== listTitle || cached.metadata.price !== listPrice;
      };

      const enrichedResults = await Promise.allSettled(
        rawPackages.map((pkg) =>
          needsPkgEnrich(pkg)
            ? Promise.allSettled([
                pkg.description || pkg.overview
                  ? Promise.resolve({ data: { data: pkg } })
                  : getPackageById(pkg.id),
                getPackageItineraries(pkg.id),
                getPackageHighlights(pkg.id),
                getPackageInclusions(pkg.id),
                getPackageExclusions(pkg.id),
                getPackageFaqs(pkg.id),
                getPackagePricingTiers(pkg.id),
                getPackagePublicPolicies(pkg.id),
              ])
            : Promise.resolve(null)
        )
      );

      for (let i = 0; i < rawPackages.length; i++) {
        const basePkg = rawPackages[i];
        const cachedDoc = existingDocsMap.get(`package:${basePkg.id}`);
        const batchRes = enrichedResults[i];
        if (batchRes.status === "fulfilled" && batchRes.value === null && cachedDoc) {
          fetchedDocs.push(cachedDoc);
          continue;
        }
        const [detailRes, itinRes, hlRes, incRes, excRes, faqRes, tierRes, policyRes] =
          batchRes.status === "fulfilled" && Array.isArray(batchRes.value)
            ? batchRes.value
            : ([null, null, null, null, null, null, null, null] as any[]);

        const detail =
          detailRes?.status === "fulfilled"
            ? detailRes.value?.data?.data ?? detailRes.value?.data ?? basePkg
            : basePkg;
        const pkg = { ...basePkg, ...detail };

        const rawItins =
          itinRes?.status === "fulfilled" && extractRecords(itinRes.value).length > 0
            ? extractRecords(itinRes.value)
            : Array.isArray(pkg.itineraries)
              ? pkg.itineraries
              : [];
        const itineraries = rawItins
          .map((it: any, idx: number) => {
            const day = it.day_number ?? it.day ?? idx + 1;
            const title = it.title || it.heading || "";
            const descText = stripHtml(it.description || it.desc || it.details || "");
            return `Day ${day}${title ? `: ${title}` : ""}${descText ? ` — ${descText}` : ""}`;
          })
          .filter(Boolean);

        const rawHighlights =
          hlRes?.status === "fulfilled" && extractRecords(hlRes.value).length > 0
            ? extractRecords(hlRes.value)
            : Array.isArray(pkg.highlights)
              ? pkg.highlights
              : [];
        const highlights = rawHighlights
          .map((h: any) => (typeof h === "string" ? h : h?.highlight || h?.title || h?.name || h?.item || ""))
          .filter(Boolean);

        const rawInclusions =
          incRes?.status === "fulfilled" && extractRecords(incRes.value).length > 0
            ? extractRecords(incRes.value)
            : Array.isArray(pkg.inclusions)
              ? pkg.inclusions
              : [];
        const inclusions = rawInclusions
          .map((inc: any) => (typeof inc === "string" ? inc : inc?.inclusion || inc?.item || inc?.title || inc?.name || ""))
          .filter(Boolean);

        const rawExclusions =
          excRes?.status === "fulfilled" && extractRecords(excRes.value).length > 0
            ? extractRecords(excRes.value)
            : Array.isArray(pkg.exclusions)
              ? pkg.exclusions
              : [];
        const exclusions = rawExclusions
          .map((exc: any) => (typeof exc === "string" ? exc : exc?.exclusion || exc?.item || exc?.title || exc?.name || ""))
          .filter(Boolean);

        const rawFaqs = faqRes?.status === "fulfilled" ? extractRecords(faqRes.value) : [];
        const faqsList = rawFaqs
          .map((f: any) => `${f.question || ""}${f.answer ? `: ${stripHtml(f.answer)}` : ""}`.trim())
          .filter(Boolean);
        const faqsText = faqsList.join(" ");

        const rawTiers = tierRes?.status === "fulfilled" ? extractRecords(tierRes.value) : [];
        const tiersList = rawTiers
          .map((t: any) => `${t.title || t.name || ""} ${t.price ? `NPR ${t.price}` : ""}`.trim())
          .filter(Boolean);
        const tiersText = tiersList.join(", ");

        const rawPolicies = policyRes?.status === "fulfilled" ? extractRecords(policyRes.value) : [];
        const policiesList = rawPolicies
          .map((p: any) => {
            const title = p.title || p.name || "";
            const body = stripHtml(p.description || p.content || p.policy || "");
            return title && body ? `${title}: ${body}` : title || body;
          })
          .filter(Boolean);

        const desc = stripHtml(pkg.description || pkg.short_description || pkg.overview || pkg.summary);
        const priceStr = pkg.price ? `NPR ${pkg.price}` : "On Request";
        const durationStr = pkg.duration || "";
        const locationStr = pkg.location || "";
        const categoryLabel = pkg.category?.name || pkg.category || pkg.type || "Package";

        fetchedDocs.push(
          makeDoc({
            id: `package:${pkg.id}`,
            sourceType: "package",
            sourceId: String(pkg.id),
            title: pkg.title || pkg.name || `Package #${pkg.id}`,
            category: String(categoryLabel),
            url: getPackageUrl(pkg),
            content: [
              pkg.title,
              desc,
              highlights.length ? `Highlights: ${highlights.join(", ")}.` : "",
              itineraries.length ? `Itinerary: ${itineraries.join(" | ")}.` : "",
              inclusions.length ? `Inclusions: ${inclusions.join(", ")}.` : "",
              exclusions.length ? `Exclusions: ${exclusions.join(", ")}.` : "",
              tiersText ? `Pricing Tiers: ${tiersText}.` : "",
              policiesList.length ? `Policies: ${policiesList.join(" | ")}.` : "",
              faqsText ? `FAQs: ${faqsText}` : "",
              categoryLabel ? `Category: ${categoryLabel}.` : "",
              locationStr ? `Location: ${locationStr}.` : "",
              durationStr ? `Duration: ${durationStr}.` : "",
              `Starting Price: ${priceStr}.`,
            ]
              .filter(Boolean)
              .join(" "),
            keywords: [
              pkg.title || "",
              String(categoryLabel),
              locationStr,
              durationStr,
              pkg.type || "",
              "itinerary",
              "roadmap",
              "highlights",
              "inclusions",
              "exclusions",
              ...highlights.slice(0, 5),
            ].filter(Boolean),
            metadata: {
              price: priceStr,
              duration: durationStr,
              location: locationStr,
              type: pkg.type,
              highlights,
              itineraries,
              inclusions,
              exclusions,
              pricingTiers: tiersList,
              policies: policiesList,
              faqs: faqsList,
              department:
                String(pkg.type || "").toLowerCase().includes("trek")
                  ? "Trekking & Adventure Team"
                  : "Tours & Holidays Team",
            },
          })
        );
      }

      // 2. Categories
      if (categoriesRes.status === "fulfilled") {
        succeededSources.add("category");
        for (const cat of extractRecords(categoriesRes.value)) {
          if (!cat?.id && !cat?.name) continue;
          const id = String(cat.id || cat.slug || cat.name);
          fetchedDocs.push(
            makeDoc({
              id: `category:${id}`,
              sourceType: "category",
              sourceId: id,
              title: cat.name || cat.title || id,
              category: "Package Category",
              url: "/packages",
              content: `${cat.name || cat.title}. ${stripHtml(cat.description)}`,
              keywords: [cat.name || "", cat.slug || ""],
              metadata: {},
            })
          );
        }
      }

      // 3. Hotels (enrich missing descriptions via getHotelById)
      if (hotelsRes.status === "fulfilled") {
        succeededSources.add("hotel");
        const baseHotels = extractRecords(hotelsRes.value).filter((h: any) => Boolean(h?.id));
        const hotelDetails = await Promise.allSettled(
          baseHotels.map((h: any) =>
            h.description ? Promise.resolve({ data: { data: h } }) : getHotelById(h.id)
          )
        );
        for (let i = 0; i < baseHotels.length; i++) {
          const base = baseHotels[i];
          const res = hotelDetails[i];
          const detail = res.status === "fulfilled" ? res.value?.data?.data ?? res.value?.data ?? base : base;
          const h = { ...base, ...detail };
          const priceStr = h.price_per_night || h.price ? `NPR ${h.price_per_night || h.price}` : "On Request";
          const locationStr = h.location || h.city || h.address || "";
          const desc = stripHtml(h.description || h.overview || h.amenities);
          fetchedDocs.push(
            makeDoc({
              id: `hotel:${h.id}`,
              sourceType: "hotel",
              sourceId: String(h.id),
              title: h.name || h.title || `Hotel #${h.id}`,
              category: "Hotel Booking",
              url: `/hotels/${h.id}`,
              content: [h.name || h.title, desc, locationStr ? `Location: ${locationStr}.` : "", `Price: ${priceStr}.`]
                .filter(Boolean)
                .join(" "),
              keywords: ["hotel", h.name || "", locationStr, h.category || ""],
              metadata: {
                price: priceStr,
                location: locationStr,
                department: "Hotel Booking Team",
              },
            })
          );
        }
      }

      // 4. Vehicles (enrich missing descriptions via getVehicleById)
      if (vehiclesRes.status === "fulfilled") {
        succeededSources.add("vehicle");
        const baseVehicles = extractRecords(vehiclesRes.value).filter((v: any) => Boolean(v?.id));
        const vehicleDetails = await Promise.allSettled(
          baseVehicles.map((v: any) => {
            const hasRouteWithoutSeats =
              Array.isArray(v.rental_route_vehicles) &&
              v.rental_route_vehicles.some((r: any) => r?.route && !Array.isArray(r.seats));
            return v.description && !hasRouteWithoutSeats
              ? Promise.resolve({ data: { data: v } })
              : getVehicleById(v.id);
          })
        );
        for (let i = 0; i < baseVehicles.length; i++) {
          const base = baseVehicles[i];
          const res = vehicleDetails[i];
          const detail = res.status === "fulfilled" ? res.value?.data?.data ?? res.value?.data ?? base : base;
          const v = { ...base, ...detail };
          const vInfo = extractVehicleCrawlerInfo(v);
          const desc = stripHtml(v.description || v.overview || v.features);
          fetchedDocs.push(
            makeDoc({
              id: `vehicle:${v.id}`,
              sourceType: "vehicle",
              sourceId: String(v.id),
              title: v.name || v.title || v.vehicle_type || `Vehicle #${v.id}`,
              category: vInfo.category,
              url: vInfo.url,
              content: [
                v.name || v.title,
                desc,
                `Type: ${v.vehicle_type || v.type || "Vehicle"}.`,
                v.fuel_type ? `Fuel: ${v.fuel_type}.` : "",
                `Seats: ${v.seats || v.capacity || "N/A"}.`,
                vInfo.routeText,
                vInfo.scheduleText,
                vInfo.datesText,
                vInfo.luggageText,
                `Price: ${vInfo.priceStr}.`,
              ]
                .filter(Boolean)
                .join(" "),
              keywords: [
                "vehicle",
                vInfo.isRegularRoute ? "regular route" : "rental",
                v.name || "",
                v.vehicle_type || "",
                v.fuel_type || "",
              ].filter(Boolean),
              metadata: {
                price: vInfo.priceStr,
                department: "Vehicle Rental Team",
              },
            })
          );
        }
      }

      // 5. Visa Categories (enrich with info, document requirements & pricing tiers)
      if (visaRes.status === "fulfilled") {
        succeededSources.add("visa");
        const baseVisas = extractRecords(visaRes.value).filter((v: any) => Boolean(v?.id));
        const visaBatch = await Promise.allSettled(
          baseVisas.map((v: any) =>
            Promise.allSettled([
              getVisaPublicInformation(v.id),
              getVisaPublicDocumentRequirements(v.id),
              getVisaPublicPricingTiers(v.id),
            ])
          )
        );
        for (let i = 0; i < baseVisas.length; i++) {
          const visa = baseVisas[i];
          const batchRes = visaBatch[i];
          const [infoRes, docReqRes, tierRes] =
            batchRes.status === "fulfilled" ? batchRes.value : ([null, null, null] as any[]);

          const extraInfo =
            infoRes?.status === "fulfilled"
              ? extractRecords(infoRes.value)
                .map((item: any) => stripHtml(item.description || item.content || item.title))
                .filter(Boolean)
                .join(" ")
              : "";
          const docReqs =
            docReqRes?.status === "fulfilled"
              ? extractRecords(docReqRes.value)
                .map((item: any) => stripHtml(item.document_name || item.title || item.name || item.description))
                .filter(Boolean)
              : [];
          const tiers =
            tierRes?.status === "fulfilled"
              ? extractRecords(tierRes.value)
                .map((t: any) => `${t.title || t.name || ""} ${t.price ? `NPR ${t.price}` : ""}`.trim())
                .filter(Boolean)
              : [];

          const rawTitle = visa.country_name || visa.name || visa.title || `Visa #${visa.id}`;
          const title = /visa/i.test(rawTitle) ? rawTitle : `${rawTitle} Visa`;
          const priceStr = visa.price || visa.fee ? `NPR ${visa.price || visa.fee}` : "";
          const desc = stripHtml(visa.description) || extraInfo;
          fetchedDocs.push(
            makeDoc({
              id: `visa:${visa.id}`,
              sourceType: "visa",
              sourceId: String(visa.id),
              title,
              category: "Visa Services",
              url: `/visa/${visa.id}`,
              content: [
                `${title} service.`,
                desc,
                docReqs.length ? `Required Documents: ${docReqs.join(", ")}.` : "",
                tiers.length ? `Pricing Tiers: ${tiers.join(", ")}.` : "",
                visa.visa_type ? `Type: ${visa.visa_type}.` : "",
                priceStr ? `Fee: ${priceStr}.` : "",
                visa.processing_time ? `Processing Time: ${visa.processing_time}.` : "",
              ]
                .filter(Boolean)
                .join(" "),
              keywords: ["visa", title, visa.visa_type || "", "documents", "requirements"].filter(Boolean),
              metadata: {
                price: priceStr,
                duration: visa.processing_time,
                documents: docReqs,
                pricingTiers: tiers,
                department: "Visa & Documentation Team",
              },
            })
          );
        }
      }

      // 6. Insurance Plans (enrich with info, pricing tiers & document requirements)
      if (insuranceRes.status === "fulfilled") {
        succeededSources.add("insurance");
        const baseIns = extractRecords(insuranceRes.value).filter((ins: any) => Boolean(ins?.id));
        const insBatch = await Promise.allSettled(
          baseIns.map((ins: any) =>
            Promise.allSettled([
              getInsuranceInformationByPlan(ins.id),
              getInsurancePricingTiersByPlan(ins.id),
              getInsuranceDocumentRequirementsByPlan(ins.id),
            ])
          )
        );
        for (let i = 0; i < baseIns.length; i++) {
          const ins = baseIns[i];
          const batchRes = insBatch[i];
          const [infoRes, tierRes, docReqRes] =
            batchRes.status === "fulfilled" ? batchRes.value : ([null, null, null] as any[]);

          const extraInfo =
            infoRes?.status === "fulfilled"
              ? extractRecords(infoRes.value)
                .map((item: any) => stripHtml(item.description || item.content || item.title))
                .filter(Boolean)
                .join(" ")
              : "";
          const tiers =
            tierRes?.status === "fulfilled"
              ? extractRecords(tierRes.value)
                .map((t: any) => `${t.title || t.name || ""} ${t.price ? `NPR ${t.price}` : ""}`.trim())
                .filter(Boolean)
              : [];
          const docReqs =
            docReqRes?.status === "fulfilled"
              ? extractRecords(docReqRes.value)
                .map((item: any) => stripHtml(item.document_name || item.title || item.name))
                .filter(Boolean)
              : [];

          const priceStr = ins.price ? `NPR ${ins.price}` : "";
          const desc = stripHtml(ins.description || ins.coverage) || extraInfo;
          fetchedDocs.push(
            makeDoc({
              id: `insurance:${ins.id}`,
              sourceType: "insurance",
              sourceId: String(ins.id),
              title: ins.name || ins.title || `Insurance Plan #${ins.id}`,
              category: "Travel Insurance",
              url: `/insurance/${ins.id}`,
              content: [
                ins.name || ins.title,
                desc,
                tiers.length ? `Pricing Tiers: ${tiers.join(", ")}.` : "",
                docReqs.length ? `Required Documents: ${docReqs.join(", ")}.` : "",
                priceStr ? `Price: ${priceStr}.` : "",
              ]
                .filter(Boolean)
                .join(" "),
              keywords: ["insurance", "travel insurance", ins.name || "", "coverage", "documents"].filter(Boolean),
              metadata: {
                price: priceStr,
                documents: docReqs,
                pricingTiers: tiers,
                department: "Travel Insurance Team",
              },
            })
          );
        }
      }

      // 7. Work Permits & Countries (enrich with country info, highlights & document requirements)
      if (workPermitGroupedRes.status === "fulfilled" || countriesRes.status === "fulfilled") {
        succeededSources.add("work_permit");
        const grouped = workPermitGroupedRes.status === "fulfilled" ? extractRecords(workPermitGroupedRes.value) : [];
        const countries = countriesRes.status === "fulfilled" ? extractRecords(countriesRes.value) : [];
        const seen = new Set<string>();

        const countryIds = Array.from(
          new Set([
            ...grouped.map((g: any) => g.country_id || g.id).filter(Boolean),
            ...countries.map((c: any) => c.id).filter(Boolean),
          ])
        );

        const wpExtraMap = new Map<string, { info: string; highlights: string[]; docs: string[] }>();
        const wpBatches = await Promise.allSettled(
          countryIds.map((cid) =>
            Promise.allSettled([
              getWorkPermitCountryInformation(cid),
              getPublicWorkPermitHighlights(cid),
              getWorkPermitDocumentRequirements(Number(cid)),
            ])
          )
        );
        for (let i = 0; i < countryIds.length; i++) {
          const cid = String(countryIds[i]);
          const batchRes = wpBatches[i];
          const [infoRes, hlRes, docRes] =
            batchRes.status === "fulfilled" ? batchRes.value : ([null, null, null] as any[]);
          const info =
            infoRes?.status === "fulfilled"
              ? extractRecords(infoRes.value)
                .map((x: any) => stripHtml(x.description || x.content || x.title))
                .filter(Boolean)
                .join(" ")
              : "";
          const highlights =
            hlRes?.status === "fulfilled"
              ? extractRecords(hlRes.value)
                .map((x: any) => stripHtml(x.highlight || x.title || x.name))
                .filter(Boolean)
              : [];
          const docs =
            docRes?.status === "fulfilled"
              ? extractRecords(docRes.value)
                .map((x: any) => stripHtml(x.document_name || x.title || x.name))
                .filter(Boolean)
              : [];
          wpExtraMap.set(cid, { info, highlights, docs });
        }

        for (const wp of grouped) {
          const cid = wp.country_id || wp.id;
          if (!cid) continue;
          const key = `${cid}_${wp.permit_type || "permit"}`;
          seen.add(key);
          const countryName = wp.country_name || wp.country?.name || wp.name || `Country #${cid}`;
          const extra = wpExtraMap.get(String(cid));
          fetchedDocs.push(
            makeDoc({
              id: `work_permit:${key}`,
              sourceType: "work_permit",
              sourceId: key,
              title: `${countryName} — ${wp.permit_type || "Work Permit"}`,
              category: "Work Permit",
              url: `/work-permit/${cid}`,
              content: [
                `${countryName} ${wp.permit_type || "Work Permit"}.`,
                stripHtml(wp.description) || extra?.info || "",
                extra?.highlights.length ? `Highlights: ${extra.highlights.join(", ")}.` : "",
                extra?.docs.length ? `Required Documents: ${extra.docs.join(", ")}.` : "",
              ]
                .filter(Boolean)
                .join(" "),
              keywords: ["work permit", countryName, wp.permit_type || "", "highlights", "documents"].filter(Boolean),
              metadata: {
                highlights: extra?.highlights,
                documents: extra?.docs,
                department: "Visa & Documentation Team",
              },
            })
          );
        }

        for (const c of countries) {
          if (!c?.id) continue;
          const key = `${c.id}_country`;
          if (seen.has(key)) continue;
          const extra = wpExtraMap.get(String(c.id));
          fetchedDocs.push(
            makeDoc({
              id: `work_permit:${key}`,
              sourceType: "work_permit",
              sourceId: String(c.id),
              title: `${c.name || c.country_name} Work Permit & Visa`,
              category: "Work Permit",
              url: `/work-permit/${c.id}`,
              content: [
                `Work permit and travel services for ${c.name || c.country_name}.`,
                stripHtml(c.description) || extra?.info || "",
                extra?.highlights.length ? `Highlights: ${extra.highlights.join(", ")}.` : "",
                extra?.docs.length ? `Required Documents: ${extra.docs.join(", ")}.` : "",
              ]
                .filter(Boolean)
                .join(" "),
              keywords: ["work permit", c.name || c.country_name || "", "highlights", "documents"].filter(Boolean),
              metadata: {
                highlights: extra?.highlights,
                documents: extra?.docs,
                department: "Visa & Documentation Team",
              },
            })
          );
        }
      }

      // 8. Documents
      if (documentsRes.status === "fulfilled") {
        succeededSources.add("document");
        for (const d of extractRecords(documentsRes.value)) {
          if (!d?.id) continue;
          fetchedDocs.push(
            makeDoc({
              id: `document:${d.id}`,
              sourceType: "document",
              sourceId: String(d.id),
              title: d.title || d.name || `Document #${d.id}`,
              category: "Documentation",
              url: `/documentation/${d.id}`,
              content: `${d.title || d.name}. ${stripHtml(d.description || d.requirements || d.content)}`,
              keywords: ["documentation", "document", d.title || d.name || ""],
              metadata: {
                department: "Visa & Documentation Team",
              },
            })
          );
        }
      }

      // 9. Travel Guides
      if (guidesRes.status === "fulfilled") {
        succeededSources.add("travel_guide");
        for (const g of extractRecords(guidesRes.value)) {
          if (!g?.id) continue;
          fetchedDocs.push(
            makeDoc({
              id: `travel_guide:${g.id}`,
              sourceType: "travel_guide",
              sourceId: String(g.id),
              title: g.title || g.name || `Travel Guide #${g.id}`,
              category: "Travel Guide",
              url: "/travel-guide",
              content: `${g.title || g.name}. ${stripHtml(g.description || g.content)}`,
              keywords: ["travel guide", g.title || ""],
              metadata: {},
            })
          );
        }
      }

      // 10. Blogs
      if (blogsRes.status === "fulfilled") {
        succeededSources.add("blog");
        for (const b of extractRecords(blogsRes.value)) {
          if (!b?.id) continue;
          const slug = b.slug || b.id;
          fetchedDocs.push(
            makeDoc({
              id: `blog:${b.id}`,
              sourceType: "blog",
              sourceId: String(b.id),
              title: b.title || `Blog #${b.id}`,
              category: "Blog & Travel Stories",
              url: `/blog/${slug}`,
              content: `${b.title}. ${stripHtml(b.excerpt || b.summary || b.content || b.description)}`,
              keywords: ["blog", b.title || "", b.category?.name || ""],
              metadata: {},
            })
          );
        }
      }

      // 11. Galleries
      if (galleriesRes.status === "fulfilled") {
        succeededSources.add("gallery");
        for (const g of extractRecords(galleriesRes.value)) {
          if (!g?.id) continue;
          fetchedDocs.push(
            makeDoc({
              id: `gallery:${g.id}`,
              sourceType: "gallery",
              sourceId: String(g.id),
              title: g.title || g.caption || `Gallery #${g.id}`,
              category: "Gallery",
              url: "/gallery",
              content: `${g.title || g.caption || "Photo Gallery"}. ${stripHtml(g.description)}`,
              keywords: ["gallery", "photo", g.title || ""],
              metadata: {},
            })
          );
        }
      }

      // 12. CMS Pages
      if (pagesRes.status === "fulfilled") {
        succeededSources.add("cms_page");
        for (const p of extractRecords(pagesRes.value)) {
          if (!p?.id && !p?.name) continue;
          const id = String(p.id || p.name);
          const content = stripHtml(p.content || p.description || p.body);
          if (!content && !p.title) continue;
          fetchedDocs.push(
            makeDoc({
              id: `cms_page:${id}`,
              sourceType: "cms_page",
              sourceId: id,
              title: p.title || p.name || id,
              category: "Website Page",
              url: p.slug ? `/${p.slug}` : "/",
              content: `${p.title || p.name}. ${content}`,
              keywords: [p.name || "", p.title || ""],
              metadata: {},
            })
          );
        }
      }

      const diff = await vectorDb.syncDocuments(fetchedDocs, succeededSources);
      const stats = vectorDb.getStats();

      this.emit({
        isSyncing: false,
        lastSyncAt: stats.lastSyncAt,
        totalDocs: stats.totalDocs,
        added: diff.added,
        updated: diff.updated,
        deleted: diff.deleted,
        unchanged: diff.unchanged,
        succeededSources: succeededSources.size,
      });
    } catch (err: any) {
      this.emit({
        isSyncing: false,
        error: err?.message || "Sync interrupted",
      });
    } finally {
      this.isSyncing = false;
      this.activeSyncPromise = null;
    }

    return this.lastStatus;
    };

    this.activeSyncPromise = run();
    return this.activeSyncPromise;
  }
}

export const websiteCrawler = new WebsiteCrawler();
