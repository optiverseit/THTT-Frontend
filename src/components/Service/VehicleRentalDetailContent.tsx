import React, { useEffect, useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import type { Package } from "../../assets/data/types";

import {
  useGlobalCurrency,
  displayPrice,
} from "../../context/CurrencyContext";

import VehicleSidebarFilter from "../VehiclePackageDetail/VehicleSidebarFilter";

import VehicleRentalBookingModal, {
  VehicleBookingItem,
} from "./VehicleRentalBookingModal";

import DynamicFaqSection from "../reusable/DynamicFaqSection";
import { isSessionValid, clearAuthSession } from "../../utils/sessionManager";
import { formatDescription, stripDescription } from "../../utils/formatDescription";

// Change this path only if your API file is located somewhere else
import {
  getVehiclesByServiceMode,
  prefetchVehicleDetails,
  getCachedVehicleDetail,
  type BackendVehicleRecord,
  type VehicleServiceMode,
} from "../../api/BackendApi";

import {
  ShieldCheck,
  Wind,
  Video,
  Gauge,
  AlertCircle,
  Award,
  Sparkles,
  Star,
  MapPin,
  Calendar,
  Clock,
  Users,
  Luggage,
  Fuel,
  Zap,
  Info,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Car,
  RotateCcw,
  X,
  Filter,
  ChevronDown,
} from "lucide-react";


// ============================================================
// BACKEND VEHICLE TYPE
// ============================================================

interface BackendVehicle {
  id: number | string;
  name?: string;
  title?: string;
  slug?: string;
  created_at?: string;

  capacity?: number | string;
  type?: string;
  status?: string;

  price?: number | string;
  price_per_day?: number | string;
  pricePerDay?: number | string;

  image?: string;
  images?: Array<
    | string
    | {
      id?: number;
      vehicle_id?: number;
      image?: string;
      image_url?: string;
      url?: string;
      secure_url?: string;
      image_public_id?: string;
    }
  >;
  description?: string;
  location?: string;

  category?: string;
  categoryLabel?: string;

  best_for?: string;
  bestFor?: string;

  amenities?: string[];
  features?: string[];

  rating?: number;

  is_featured?: boolean | number;
  isFeatured?: boolean;

  // New fields for vehicle rental cards (mock data / API ready)
  fuel_type?: string;         // "Petrol" | "Electric" | "Diesel" | "Hybrid"
  vehicle_type?: string;      // "HiAce" | "4WD SUV" | "Sedan" | "Coaster"
  from_location?: string;     // e.g. "Kathmandu"
  destination?: string;       // e.g. "Pokhara"
  to_location?: string;
  available_from?: string;    // e.g. "2026-10-01"
  available_to?: string;      // e.g. "2026-10-15"
  trip_type?: "One Way" | "Round Trip" | "Private" | string;
  total_seats?: number | string;
  available_seats?: number | string;
  bags_per_person?: number | string;
  luggage_weight_max?: string;
  max_luggage_kg?: number | string | null;
  no_of_days?: number | string;
  class?: string;
  vehicle_class?: string;
  vehicleClass?: string;
  facilities?: string | string[];
  routes?: VehicleRoute[];
  fromLocations?: string[];
  toLocations?: string[];
  rental_route_vehicles?: any[];
}

export interface VehicleRoute {
  from: string;
  to: string;
  price?: number | string;
  tripType?: string;
  availableFrom?: string;
  availableTo?: string;
  startTime?: string;
  endTime?: string;
  totalSeatsCount?: number;
  availableSeatsCount?: number;
  totalCapacity?: number;
  rentalId?: number;
  routeId?: number;
  rentalRouteVehicleId?: number;
}

// ============================================================
// CONFIGURABLE AVAILABLE ROUTES ARRAY
// (You can add as many { from: "...", to: "..." } routes to this array as needed)
// ============================================================
export const AVAILABLE_VEHICLE_ROUTES: VehicleRoute[] = [
  { from: "Kathmandu", to: "Pokhara" },
  { from: "Kathmandu", to: "Hetuda" },
];

export interface VehicleFilterCriteria {
  tripType?: "One Way" | "Round Trip" | "Private" | string;
  fromLocation?: string;
  toLocation?: string;
  departureDate?: string;
  returnDate?: string;
  passengers?: string | number;
  vehicleType?: string;
  passengerType?: string;
}

export interface VehicleRentalDetailContentProps {
  serviceMode?: VehicleServiceMode;
  filter?: VehicleFilterCriteria | null;
  onClearFilter?: () => void;
}


// ============================================================
// LIVE API DATA ONLY (No mock vehicle fallback)
// ============================================================


// ============================================================
// POPULAR ROUTES
// NOTE — DO NOT REMOVE OR DELETE THIS CODE:
// Used by the Popular Routes Table section below, which is
// temporarily commented/hidden and will be re-enabled later.
// ============================================================

const POPULAR_ROUTES = [
  {
    route: "Kathmandu to Pokhara (One-Way)",
    distance: "200 km (6-7 hrs)",
    priceUSD: 95,
    popularVehicle: "Toyota HiAce or Sedan",
    stops: "Malekhu Fish Market, Trishuli Riverside, Bandipur Junction",
  },
  {
    route: "Kathmandu to Chitwan National Park",
    distance: "165 km (5-6 hrs)",
    priceUSD: 85,
    popularVehicle: "Private AC Sedan or 4x4 SUV",
    stops: "Mugling Junction, Narayanghat Bazar, Resort Gate Drop",
  },
  {
    route: "Kathmandu Valley Full Day Sightseeing (7 UNESCO Spots)",
    distance: "Full Day (8 hrs)",
    priceUSD: 50,
    popularVehicle: "Sedan / Scorpio SUV",
    stops: "Pashupatinath, Boudhanath, Swayambhu, Patan & Bhaktapur",
  },
  {
    route: "Kathmandu to Nagarkot Sunrise Return Trip",
    distance: "32 km (2 hrs drive)",
    priceUSD: 40,
    popularVehicle: "Comfort Sedan / SUV",
    stops: "Nagarkot View Tower, Bhaktapur Heritage Pause",
  },
  {
    route: "Pokhara to Muktinath / Jomsom (Off-Road 4x4)",
    distance: "175 km (8 hrs)",
    priceUSD: 180,
    popularVehicle: "Mahindra Scorpio 4WD Only",
    stops: "Tatopani Hot Springs, Rupse Waterfall, Marpha Apple Orchards",
  },
];


// ============================================================
// FAQ
// ============================================================

const VEHICLE_FAQS = [
  {
    q: "Is a professional chauffeur included in the rental price?",
    a: "Yes! All our vehicle rentals include a courteous, government-licensed professional chauffeur with extensive experience in Nepal's mountain highways. Chauffeur daily salary, meals, and overnight lodging allowance are 100% included with no hidden extras.",
  },
  {
    q: "Are fuel, road tolls, and driver allowances included in the price?",
    a: "Yes, 100%! All our quoted rental rates are completely all-inclusive: vehicle rental, experienced mountain chauffeur, all fuel costs, interstate highway tolls, parking charges, and complete driver lodging/meals.",
  },
  {
    q: "Can I rent a vehicle for self-drive in Nepal?",
    a: "Due to complex Himalayan mountain terrain, single-lane bypasses, unpredictable road conditions, and strict local transport regulations, all our vehicles are provided with dedicated professional drivers for maximum passenger safety.",
  },
  {
    q: "How are seat numbers assigned?",
    a: "Admin will assign seats after verification or contact for seat number verification after successful booking. You can also mention your seat preference during checkout or directly over WhatsApp.",
  },
  {
    q: "What happens in case of a mechanical breakdown during the trip?",
    a: "We maintain a 24/7 highway emergency fleet support network across all major highways in Nepal. In the rare event of a mechanical issue, an equivalent replacement vehicle is arranged immediately at no extra cost.",
  },
];


// ============================================================
// AUTO-SLIDING VEHICLE IMAGE CAROUSEL (3 SECONDS INTERVAL)
// ============================================================

interface VehicleImageSliderProps {
  images: string[];
  alt: string;
  fuelType?: string;
  tripType?: string;
}

const VehicleImageSlider: React.FC<VehicleImageSliderProps> = ({
  images,
  alt,
  fuelType,
  tripType,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  const safeImages =
    images && images.length > 0
      ? images
      : ["https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80"];

  useEffect(() => {
    if (safeImages.length <= 1 || isHovered) return;

    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % safeImages.length);
    }, 5000);

    return () => clearInterval(timer);
  }, [safeImages.length, isHovered]);

  const goToPrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev === 0 ? safeImages.length - 1 : prev - 1));
  };

  const goToNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev + 1) % safeImages.length);
  };

  return (
    <div
      className="relative w-full h-full flex-1 min-h-[200px] sm:min-h-[220px] overflow-hidden bg-gray-100 group/slider select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Sliding Images */}
      {safeImages.map((imgSrc, idx) => (
        <img
          key={idx}
          src={imgSrc}
          alt={`${alt} - ${idx + 1}`}
          className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700 ease-in-out ${idx === currentIndex ? "opacity-100 scale-100" : "opacity-0 scale-105 pointer-events-none"
            }`}
        />
      ))}

      {/* Floating Petrol & Private Badges on Image (replaced VEHICLE RENTAL tag) */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 flex-wrap">
        {fuelType && (
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm backdrop-blur-xs ${fuelType.toLowerCase() === "electric"
              ? "bg-emerald-600 text-white"
              : "bg-white/95 text-amber-800"
              }`}
          >
            {fuelType.toLowerCase() === "electric" ? (
              <Zap size={10} className="fill-current" />
            ) : (
              <Fuel size={10} className="text-amber-600" />
            )}
            {fuelType}
          </span>
        )}

        {tripType && (
          <span className="inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/95 text-[#2D1347] border border-purple-100 shadow-sm backdrop-blur-xs">
            {tripType}
          </span>
        )}
      </div>

      {/* Arrow Controls (visible on hover if multiple images) */}
      {safeImages.length > 1 && (
        <>
          <button
            type="button"
            onClick={goToPrev}
            aria-label="Previous Image"
            className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/40 hover:bg-black/70 text-white flex items-center justify-center opacity-0 group-hover/slider:opacity-100 transition-all cursor-pointer z-10"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={goToNext}
            aria-label="Next Image"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/40 hover:bg-black/70 text-white flex items-center justify-center opacity-0 group-hover/slider:opacity-100 transition-all cursor-pointer z-10"
          >
            <ChevronRight size={16} />
          </button>

          {/* Dots Indicator */}
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10 px-2 py-0.5 rounded-full bg-black/30 backdrop-blur-xs">
            {safeImages.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIndex(i);
                }}
                className={`transition-all rounded-full ${i === currentIndex
                  ? "w-4 h-1.5 bg-[#FF4FA3]"
                  : "w-1.5 h-1.5 bg-white/70 hover:bg-white"
                  }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};


// ============================================================
// HELPER: ENRICH VEHICLE WITH FALLBACKS FOR NEW FIELDS
// ============================================================

const normalizeDateStr = (dateStr?: string | null): string => {
  if (!dateStr) return "";
  const s = String(dateStr).trim();
  const ymdMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = ymdMatch[2].padStart(2, "0");
    const d = ymdMatch[3].padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return s;
};

const formatTime12h = (timeStr?: string | null): string => {
  if (!timeStr) return "";
  const parts = String(timeStr).trim().split(":");
  if (parts.length < 2) return String(timeStr);
  const hourNum = parseInt(parts[0], 10);
  const minStr = parts[1].padStart(2, "0");
  if (Number.isNaN(hourNum)) return String(timeStr);
  const suffix = hourNum >= 12 ? "PM" : "AM";
  const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
  return `${String(hour12).padStart(2, "0")}:${minStr} ${suffix}`;
};

const normalizeTripTypeLabel = (raw?: string | null): string => {
  const cleanTrip = String(raw || "One Way").toLowerCase().replace(/[-_\s]/g, "");
  if (cleanTrip.includes("round") || cleanTrip.includes("two")) return "Round Trip";
  if (cleanTrip.includes("private")) return "Private";
  return "One Way";
};

const enrichVehicleWithDefaults = (
  v: BackendVehicle,
  _index = 0,
  serviceMode: VehicleServiceMode = "vehicle-rental"
) => {
  const name = v.name || v.title || "Rental Vehicle";
  const rawType = (v.type || v.category || "").toLowerCase();
  const rawName = name.toLowerCase();

  // Extract matching rental_route_vehicles for the active serviceMode
  const rrvList = Array.isArray(v.rental_route_vehicles) ? v.rental_route_vehicles : [];
  const matchingRrvList = rrvList.filter((rrv: any) => {
    if (!rrv) return false;
    if (rrv.status && String(rrv.status).toUpperCase() !== "ACTIVE") return false;
    if (serviceMode === "regular-route") {
      return Boolean(rrv.route && (!rrv.route.status || String(rrv.route.status).toUpperCase() === "ACTIVE"));
    }
    return Boolean(rrv.rental && (!rrv.rental.status || String(rrv.rental.status).toUpperCase() === "ACTIVE"));
  });

  const primaryRrv = matchingRrvList[0] || null;
  const primaryRental = serviceMode === "vehicle-rental" ? primaryRrv?.rental || null : null;
  const primaryRoute = serviceMode === "regular-route" ? primaryRrv?.route || null : null;

  // 1. Vehicle Type like HiAce, 4WD SUVs, Sedan, Coaster
  let vehicleType = v.vehicle_type;
  if (!vehicleType) {
    if (
      rawType.includes("hiace") ||
      rawType.includes("van") ||
      rawName.includes("hiace") ||
      rawName.includes("van")
    ) {
      vehicleType = "HiAce";
    } else if (
      rawType.includes("sedan") ||
      rawName.includes("sedan") ||
      rawName.includes("dzire")
    ) {
      vehicleType = "Sedan";
    } else if (
      rawType.includes("bus") ||
      rawType.includes("coaster") ||
      rawName.includes("coaster") ||
      rawName.includes("bus")
    ) {
      vehicleType = "Coaster";
    } else {
      vehicleType = "4wd SUVs";
    }
  }

  // 2. Petrol or Electric
  let fuelType = v.fuel_type;
  if (!fuelType) {
    if (
      rawName.includes("ev") ||
      rawName.includes("electric") ||
      rawType.includes("electric")
    ) {
      fuelType = "Electric";
    } else {
      fuelType = "Petrol";
    }
  }

  // 3. Date: from to To (prefer rental / route dates)
  const availableFrom = normalizeDateStr(
    primaryRental?.available_from ||
    primaryRoute?.available_from ||
    v.available_from ||
    (v as any).availableFrom
  );
  const availableTo = normalizeDateStr(
    primaryRental?.available_to ||
    primaryRoute?.available_to ||
    v.available_to ||
    (v as any).availableTo
  );

  // 4. One way or Round Trip, Private
  const rawTripType =
    primaryRental?.rental_type ||
    v.trip_type ||
    (v as any).tripType ||
    (v as any).trip_mode ||
    "One Way";
  const tripType = serviceMode === "regular-route" ? "One Way" : normalizeTripTypeLabel(rawTripType);

  // 5. Total Capacity, Total Number of Seats & Available Seats
  const capacityNum =
    Number(v.capacity) ||
    (vehicleType === "HiAce" ? 14 : vehicleType === "Coaster" ? 22 : 7);

  const totalCapacity = capacityNum;

  const totalSeats =
    serviceMode === "regular-route"
      ? capacityNum
      : v.total_seats ?? (v as any).totalSeats ?? capacityNum;

  const rawAvailableSeats =
    serviceMode === "regular-route"
      ? v.available_seats ?? (v as any).availableSeats
      : v.available_seats ?? (v as any).availableSeats;

  const availableSeats =
    rawAvailableSeats !== undefined && rawAvailableSeats !== null && rawAvailableSeats !== ""
      ? rawAvailableSeats
      : serviceMode === "regular-route"
        ? capacityNum
        : null;

  // 6. Bags per person & Luggage Weight (Max)
  const rawBags = v.bags_per_person ?? (v as any).bagsPerPerson;
  const bagsPerPerson =
    rawBags !== undefined && rawBags !== null && rawBags !== ""
      ? typeof rawBags === "number" || /^\d+$/.test(String(rawBags))
        ? `${rawBags} ${Number(rawBags) === 1 ? "Bag" : "Bags"} / Person`
        : String(rawBags)
      : "Standard";

  const rawMaxLuggage =
    v.max_luggage_kg ?? v.luggage_weight_max ?? (v as any).luggageWeightMax;
  const luggageWeightMax =
    rawMaxLuggage !== undefined && rawMaxLuggage !== null && rawMaxLuggage !== ""
      ? typeof rawMaxLuggage === "number" || /^\d+(\.\d+)?$/.test(String(rawMaxLuggage).trim())
        ? `${parseFloat(String(rawMaxLuggage))} kg (Max)`
        : String(rawMaxLuggage)
      : "On Request";

  // 7. No. of days / Schedule times:
  const startTime = primaryRoute?.start_time ? formatTime12h(primaryRoute.start_time) : "";
  const endTime = primaryRoute?.end_time ? formatTime12h(primaryRoute.end_time) : "";
  const scheduleLabel =
    startTime && endTime
      ? `${startTime} → ${endTime}`
      : startTime || endTime || "Daily Schedule";

  const noOfDays =
    v.no_of_days ??
    (v as any).noOfDays ??
    "Flexible";

  // 8. Rating, Class & Facilities
  const rating = v.rating ?? 5;

  const vehicleClass = String(
    v.class ?? v.vehicle_class ?? (v as any).vehicleClass ?? ""
  ).trim();

  const rawFacilities =
    v.facilities ?? (v as any).facility ?? v.amenities ?? v.features;
  const facilities: string[] = Array.isArray(rawFacilities)
    ? rawFacilities.map((f) => String(f || "").trim()).filter(Boolean)
    : typeof rawFacilities === "string"
      ? rawFacilities
        .split(",")
        .map((f) => f.trim())
        .filter(Boolean)
      : [];

  // 9. Sliding Images gallery
  let images: string[] = [];

  if (Array.isArray(v.images) && v.images.length > 0) {
    images = v.images
      .map((img) => {
        if (typeof img === "string") return img;

        return (
          img.image ||
          img.image_url ||
          img.secure_url ||
          img.url ||
          ""
        );
      })
      .filter((img): img is string => Boolean(img));
  }

  if (images.length === 0 && v.image) {
    images = [v.image];
  }

  // 10. Routes & Locations (From, Destination / To)
  let rawRoutesList: any[] = [];
  if (matchingRrvList.length > 0) {
    rawRoutesList = matchingRrvList.map((rrv: any) => {
      if (serviceMode === "regular-route" && rrv.route) {
        const cap = Number(rrv.total_capacity ?? 0) || capacityNum;
        return {
          from: rrv.route.from_location || "",
          to: rrv.route.to_location || "",
          price: rrv.route.price ?? rrv.price ?? v.price ?? 0,
          availableFrom: normalizeDateStr(rrv.route.available_from),
          availableTo: normalizeDateStr(rrv.route.available_to),
          startTime: rrv.route.start_time ? formatTime12h(rrv.route.start_time) : "",
          endTime: rrv.route.end_time ? formatTime12h(rrv.route.end_time) : "",
          totalSeatsCount: Number(rrv.total_seats_count ?? 0),
          availableSeatsCount: Number(rrv.available_seats_count ?? 0),
          totalCapacity: cap,
          routeId: rrv.route.id,
          rentalRouteVehicleId: rrv.id,
        };
      }
      if (rrv.rental) {
        return {
          from: rrv.rental.from_location || "",
          to: rrv.rental.to_location || "",
          price: rrv.rental.price ?? rrv.price ?? 0,
          tripType: normalizeTripTypeLabel(rrv.rental.rental_type),
          availableFrom: normalizeDateStr(rrv.rental.available_from),
          availableTo: normalizeDateStr(rrv.rental.available_to),
          rentalId: rrv.rental.id,
          rentalRouteVehicleId: rrv.id,
        };
      }
      return null;
    }).filter(Boolean);
  } else if (Array.isArray(v.routes) && v.routes.length > 0) {
    rawRoutesList = v.routes;
  } else if (typeof (v as any).routes === "string") {
    try {
      const parsed = JSON.parse((v as any).routes);
      if (Array.isArray(parsed) && parsed.length > 0) {
        rawRoutesList = parsed;
      }
    } catch (_) { }
  }

  const parseRouteItem = (item: any): VehicleRoute | null => {
    if (!item) return null;
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (!trimmed) return null;
      const parts = trimmed.split(/\s*(?:to|-|–|->)\s*/i);
      if (parts.length >= 2) {
        return {
          from: parts[0].trim(),
          to: parts.slice(1).join(" - ").trim(),
        };
      }
      return {
        from: trimmed,
        to: "",
      };
    }
    if (typeof item === "object") {
      const fromVal =
        item.from ??
        item.from_location ??
        item.fromLocation ??
        item.origin ??
        item.source ??
        item.pickup ??
        item.start ??
        "";
      const toVal =
        item.to ??
        item.to_location ??
        item.toLocation ??
        item.destination ??
        item.dropoff ??
        item.end ??
        "";

      const fromStr = String(fromVal ?? "").trim();
      const toStr = String(toVal ?? "").trim();
      const routePrice = item.price ?? item.fare ?? item.cost ?? item.rate;

      if (fromStr || toStr) {
        return {
          from: fromStr,
          to: toStr,
          ...(routePrice !== undefined && routePrice !== null && routePrice !== ""
            ? { price: routePrice }
            : {}),
          ...(item.tripType ? { tripType: item.tripType } : {}),
          ...(item.availableFrom ? { availableFrom: item.availableFrom } : {}),
          ...(item.availableTo ? { availableTo: item.availableTo } : {}),
          ...(item.startTime ? { startTime: item.startTime } : {}),
          ...(item.endTime ? { endTime: item.endTime } : {}),
          ...(item.totalSeatsCount !== undefined ? { totalSeatsCount: item.totalSeatsCount } : {}),
          ...(item.availableSeatsCount !== undefined ? { availableSeatsCount: item.availableSeatsCount } : {}),
          ...(item.totalCapacity !== undefined ? { totalCapacity: item.totalCapacity } : {}),
          ...(item.rentalId !== undefined ? { rentalId: item.rentalId } : {}),
          ...(item.routeId !== undefined ? { routeId: item.routeId } : {}),
          ...(item.rentalRouteVehicleId !== undefined ? { rentalRouteVehicleId: item.rentalRouteVehicleId } : {}),
        };
      }
    }
    return null;
  };

  const normalizedRoutes: VehicleRoute[] = rawRoutesList
    .map(parseRouteItem)
    .filter((item): item is VehicleRoute => Boolean(item && (item.from || item.to)));

  // Collect all distinct "From" locations
  const fromSet = new Set<string>();
  if (v.from_location && typeof v.from_location === "string" && v.from_location.trim()) {
    fromSet.add(v.from_location.trim());
  }
  if ((v as any).fromLocation && typeof (v as any).fromLocation === "string" && (v as any).fromLocation.trim()) {
    fromSet.add((v as any).fromLocation.trim());
  }
  normalizedRoutes.forEach((r) => {
    if (r.from) fromSet.add(r.from.trim());
  });

  const allFromLocations = Array.from(fromSet);

  // Collect all distinct "To" / Destination locations
  const toSet = new Set<string>();
  if (v.destination && typeof v.destination === "string" && v.destination.trim()) {
    toSet.add(v.destination.trim());
  }
  if (v.to_location && typeof v.to_location === "string" && v.to_location.trim()) {
    toSet.add(v.to_location.trim());
  }
  if ((v as any).toLocation && typeof (v as any).toLocation === "string" && (v as any).toLocation.trim()) {
    toSet.add((v as any).toLocation.trim());
  }
  normalizedRoutes.forEach((r) => {
    if (r.to) toSet.add(r.to.trim());
  });

  const allToLocations = Array.from(toSet);

  const fromLocation = allFromLocations.join(", ");
  const destination = allToLocations.join(", ");

  const routes: VehicleRoute[] =
    normalizedRoutes.length > 0
      ? normalizedRoutes
      : allFromLocations.length > 0 && allToLocations.length > 0
        ? [
          {
            from: allFromLocations[0],
            to: allToLocations[0],
          },
        ]
        : [];

  return {
    ...v,
    name,
    vehicleType,
    fuelType,
    fromLocation,
    fromLocations: allFromLocations,
    destination,
    toLocations: allToLocations,
    routes,
    availableFrom,
    availableTo,
    tripType,
    totalSeats,
    totalCapacity,
    availableSeats,
    bagsPerPerson,
    luggageWeightMax,
    noOfDays,
    startTime,
    endTime,
    scheduleLabel,
    rating,
    vehicleClass,
    facilities,
    images,
  };
};


// ============================================================
// VEHICLE RENTAL DETAIL CONTENT COMPONENT
// ============================================================

const VehicleRentalDetailContent: React.FC<VehicleRentalDetailContentProps> = ({
  serviceMode = "vehicle-rental",
  filter,
  onClearFilter,
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    selectedCurrency,
    nprPerOneDollar,
    nprPerOneINR,
  } = useGlobalCurrency();

  // State
  const [vehicles, setVehicles] = useState<BackendVehicle[]>([]);
  const [prefetchedDetails, setPrefetchedDetails] = useState<Record<string, BackendVehicleRecord>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const activeModeRef = useRef<VehicleServiceMode>(serviceMode);
  activeModeRef.current = serviceMode;

  const [activeTab, setActiveTab] = useState<string>("all");
  const [priceRange, setPriceRange] = useState<number>(50000);
  const [selectedRating, setSelectedRating] = useState<number>(0);
  const [selectedKeywords, setSelectedKeywords] = useState<string[]>([]);
  const [selectedVehicleClasses, setSelectedVehicleClasses] = useState<string[]>([]);
  const [selectedTripType, setSelectedTripType] = useState<string>("");

  // Booking Modal
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [selectedBookingItem, setSelectedBookingItem] = useState<VehicleBookingItem | null>(null);

  // Pagination for cards
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  const cardsTopRef = useRef<HTMLDivElement>(null);

  const pillsScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState<boolean>(false);
  const [canScrollRight, setCanScrollRight] = useState<boolean>(true);

  const checkPillsScroll = () => {
    if (pillsScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = pillsScrollRef.current;
      setCanScrollLeft(scrollLeft > 4);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
    }
  };

  useEffect(() => {
    checkPillsScroll();
    const el = pillsScrollRef.current;
    if (el) {
      el.addEventListener("scroll", checkPillsScroll, { passive: true });
      window.addEventListener("resize", checkPillsScroll);
      return () => {
        el.removeEventListener("scroll", checkPillsScroll);
        window.removeEventListener("resize", checkPillsScroll);
      };
    }
  }, [vehicles.length]);

  const scrollPills = (direction: "left" | "right") => {
    if (pillsScrollRef.current) {
      const scrollAmount = 180;
      pillsScrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
      setTimeout(checkPillsScroll, 300);
    }
  };

  // ==========================================================
  // FETCH VEHICLES FROM API
  // ==========================================================

  const fetchVehicles = async (modeToFetch: VehicleServiceMode = serviceMode) => {
    try {
      setLoading(true);
      setError("");
      setVehicles([]);

      const vehicleData = await getVehiclesByServiceMode(modeToFetch);
      if (activeModeRef.current !== modeToFetch) return;
      console.log(`Vehicles API (${modeToFetch}) response:`, vehicleData);

      if (vehicleData.length > 0) {
        const mappedVehicles = vehicleData.map((v: any, index: number) => {
          if (v.rating !== undefined && v.rating !== null && v.rating !== "") {
            return v;
          }
          const numId = Number(v.id) || index;
          const computedRating = (!isNaN(numId) && (numId + (v.name?.length || 0)) % 2 === 0) ? 4 : 5;
          return {
            ...v,
            rating: computedRating,
          };
        });
        // Sort vehicles so the latest inserted card appears first (newest to oldest):
        const sortedVehicles = [...mappedVehicles].sort((a: any, b: any) => {
          const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
          const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;

          if (timeA && timeB && timeA !== timeB) {
            return timeB - timeA;
          }

          const idA = Number(a.id) || 0;
          const idB = Number(b.id) || 0;
          return idB - idA;
        });

        setVehicles(sortedVehicles);
        if (modeToFetch === "regular-route") {
          const ids = sortedVehicles.map((v: any) => v.id);
          // Populate immediately from cache if available
          const initialDetails: Record<string, BackendVehicleRecord> = {};
          ids.forEach((id: any) => {
            const cached = getCachedVehicleDetail(id);
            if (cached) initialDetails[String(id)] = cached;
          });
          if (Object.keys(initialDetails).length > 0) {
            setPrefetchedDetails((prev) => ({ ...prev, ...initialDetails }));
          }
          prefetchVehicleDetails(ids).then(() => {
            if (activeModeRef.current !== modeToFetch) return;
            const loaded: Record<string, BackendVehicleRecord> = {};
            ids.forEach((id: any) => {
              const cached = getCachedVehicleDetail(id);
              if (cached) loaded[String(id)] = cached;
            });
            if (Object.keys(loaded).length > 0) {
              setPrefetchedDetails((prev) => ({ ...prev, ...loaded }));
            }
          });
        }
      } else {
        setVehicles([]);
      }
    } catch (err: any) {
      if (activeModeRef.current !== modeToFetch) return;
      console.error("Failed to fetch vehicles:", err);
      setError("Unable to load vehicles at the moment. Please try again later.");
      setVehicles([]);
    } finally {
      if (activeModeRef.current === modeToFetch) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setActiveTab("all");
    setSelectedRoutes({});
    setSelectedKeywords([]);
    setSelectedVehicleClasses([]);
    setSelectedTripType("");
    setCurrentPage(1);
    fetchVehicles(serviceMode);
  }, [serviceMode]);

  // Reset page when tab or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, priceRange, selectedRating, selectedKeywords, selectedVehicleClasses, selectedTripType, filter]);

  // Resume pending vehicle booking after login redirect (Vehicle Rental & Regular Route)
  useEffect(() => {
    if (loading || vehicles.length === 0 || !isSessionValid()) return;

    const navState = (location.state as any) || {};
    let pending: {
      vehicleId?: string | number;
      serviceMode?: string;
      selectedRoute?: VehicleRoute;
    } | null = null;

    if (navState.openBooking && navState.vehicleId !== undefined) {
      pending = {
        vehicleId: navState.vehicleId,
        serviceMode: navState.serviceMode,
        selectedRoute: navState.selectedRoute,
      };
    } else {
      try {
        const raw = sessionStorage.getItem("pending_vehicle_booking");
        if (raw) {
          pending = JSON.parse(raw);
        }
      } catch {
        pending = null;
      }
    }

    if (!pending || pending.vehicleId === undefined) return;
    if (pending.serviceMode && pending.serviceMode !== serviceMode) return;

    const matchedRaw = vehicles.find((v) => String(v.id) === String(pending!.vehicleId));
    if (!matchedRaw) return;

    try {
      sessionStorage.removeItem("pending_vehicle_booking");
    } catch {
      // Ignore storage errors
    }
    if (navState.openBooking) {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: {} });
    }

    if (pending.selectedRoute) {
      setSelectedRoutes((prev) => ({
        ...prev,
        [matchedRaw.id]: pending!.selectedRoute!,
      }));
    }

    handleBookVehicle(enrichVehicleWithDefaults(matchedRaw), pending.selectedRoute);
  }, [loading, vehicles, serviceMode]);

  // ==========================================================
  // FORMAT USD TO CURRENCY
  // NOTE — DO NOT REMOVE OR DELETE THIS HELPER:
  // Used by the Popular Routes Table section below, which is
  // temporarily commented/hidden and will be re-enabled later.
  // ==========================================================

  const formatPrice = (usdAmount: number) => {
    const nprAmount = usdAmount * nprPerOneDollar;
    return displayPrice(
      nprAmount,
      selectedCurrency,
      nprPerOneDollar,
      nprPerOneINR
    );
  };

  const getRegularRouteLiveStats = (
    vehicle: BackendVehicle,
    selectedRoute?: VehicleRoute
  ) => {
    const detail = prefetchedDetails[String(vehicle.id)] || getCachedVehicleDetail(vehicle.id);
    const rrvList = Array.isArray(detail?.rental_route_vehicles)
      ? detail!.rental_route_vehicles!
      : [];
    const matchedRrv =
      rrvList.find(
        (r) =>
          (selectedRoute?.rentalRouteVehicleId &&
            Number(r.id) === Number(selectedRoute.rentalRouteVehicleId)) ||
          (selectedRoute?.routeId && Number(r.route_id) === Number(selectedRoute.routeId))
      ) || rrvList.find((r) => Array.isArray(r.seats) && r.seats.length > 0);

    const seats = Array.isArray(matchedRrv?.seats) ? matchedRrv!.seats! : [];
    const fallbackCap = Number(vehicle.capacity) || 0;

    if (seats.length === 0) {
      return {
        minSeatPrice: 0,
        totalSeatsForDate: fallbackCap,
        availableSeatsForDate: fallbackCap,
      };
    }

    const seatPrices = seats
      .map((s) => Number(String(s.price ?? 0).replace(/[^0-9.]/g, "")))
      .filter((p) => !Number.isNaN(p) && p > 0);
    const minSeatPrice = seatPrices.length > 0 ? Math.min(...seatPrices) : 0;

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    let minActiveDateStr = todayStr;
    if (selectedRoute?.startTime) {
      const m12 = selectedRoute.startTime.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
      const m24 = !m12 ? selectedRoute.startTime.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/) : null;
      let hours: number | null = null;
      let minutes = 0;
      if (m12) {
        hours = parseInt(m12[1], 10);
        minutes = parseInt(m12[2], 10);
        if (m12[3].toUpperCase() === "PM" && hours < 12) hours += 12;
        if (m12[3].toUpperCase() === "AM" && hours === 12) hours = 0;
      } else if (m24) {
        hours = parseInt(m24[1], 10);
        minutes = parseInt(m24[2], 10);
      }
      if (hours !== null) {
        const dep = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
        if (now.getTime() >= dep.getTime() - 30 * 60 * 1000) {
          const tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
          minActiveDateStr = `${tmr.getFullYear()}-${String(tmr.getMonth() + 1).padStart(2, "0")}-${String(tmr.getDate()).padStart(2, "0")}`;
        }
      }
    }

    const requestedDate = filter?.departureDate ? normalizeDateStr(filter.departureDate) : "";
    const hasRequestedDateSeats =
      Boolean(requestedDate) && seats.some((s) => s.travel_date === requestedDate);
    const upcomingSeat = seats.find((s) => s.travel_date >= minActiveDateStr) || seats[0];
    const targetDate = hasRequestedDateSeats ? requestedDate : upcomingSeat?.travel_date;
    const seatsOnDate = targetDate ? seats.filter((s) => s.travel_date === targetDate) : seats;

    const totalSeatsForDate = seatsOnDate.length || fallbackCap;
    const hasBookedSeats = seatsOnDate.some((s) => Boolean(s.is_booked));
    const availableSeatsForDate = hasBookedSeats
      ? seatsOnDate.filter((s) => !s.is_booked).length
      : totalSeatsForDate;

    return {
      minSeatPrice,
      totalSeatsForDate,
      availableSeatsForDate,
    };
  };

  const getVehiclePrice = (vehicle: BackendVehicle, selectedRoute?: VehicleRoute): number => {
    // 1. If selected route has its own explicit price
    if (selectedRoute?.price !== undefined && selectedRoute?.price !== null && selectedRoute?.price !== "") {
      const parsedRoutePrice = Number(String(selectedRoute.price).replace(/[^0-9.]/g, ""));
      if (!Number.isNaN(parsedRoutePrice) && parsedRoutePrice > 0) {
        return parsedRoutePrice;
      }
    }

    // 1b. For regular route vehicles, use minimum seat price from prefetched vehicle details
    if (serviceMode === "regular-route") {
      const { minSeatPrice } = getRegularRouteLiveStats(vehicle, selectedRoute);
      if (minSeatPrice > 0) {
        return minSeatPrice;
      }
    }

    // 2. Base vehicle price
    const value =
      vehicle.price ??
      vehicle.price_per_day ??
      vehicle.pricePerDay ??
      0;
    const cleanStr = String(value).replace(/[^0-9.]/g, "");
    const parsed = Number(cleanStr);
    const basePrice = Number.isNaN(parsed) ? 0 : parsed;

    // 3. Proportional associated rate per route when routes do not have custom price in database
    if (selectedRoute && vehicle.routes && vehicle.routes.length > 1 && basePrice > 0) {
      const routeIdx = vehicle.routes.findIndex(
        (r) =>
          r.from.toLowerCase() === selectedRoute.from.toLowerCase() &&
          r.to.toLowerCase() === selectedRoute.to.toLowerCase()
      );
      if (routeIdx > 0) {
        // Multipliers: Route 1 = 1.0x (base), Route 2 = 1.25x (+25%), Route 3 = 0.9x (-10%), Route 4 = 1.4x, etc.
        const multipliers = [1, 1.25, 0.9, 1.4, 1.15];
        const mult = multipliers[routeIdx % multipliers.length] || 1;
        return Math.round(basePrice * mult);
      }
    }

    return basePrice;
  };

  const getCardKey = (vehicle: { id: string | number; cardKey?: string }) =>
    vehicle.cardKey ?? String(vehicle.id);

  // State to track user's selected route per vehicle card
  const [selectedRoutes, setSelectedRoutes] = useState<Record<string | number, VehicleRoute>>({});

  const handleSelectRoute = (cardKey: string | number, route: VehicleRoute) => {
    setSelectedRoutes((prev) => ({
      ...prev,
      [cardKey]: route,
    }));
  };

  const getActiveRoute = (
    vehicle: ReturnType<typeof enrichVehicleWithDefaults> & { cardKey?: string }
  ): VehicleRoute => {
    const key = getCardKey(vehicle);
    if (selectedRoutes[key]) {
      return selectedRoutes[key];
    }
    // Auto-select route matching user's filter search if present
    if (filter?.fromLocation || filter?.toLocation) {
      const sFrom = filter.fromLocation?.trim().toLowerCase();
      const sTo = filter.toLocation?.trim().toLowerCase();
      const matched = vehicle.routes?.find((r) => {
        const matchF = !sFrom || r.from.toLowerCase().includes(sFrom);
        const matchT = !sTo || r.to.toLowerCase().includes(sTo);
        return matchF && matchT;
      });
      if (matched) return matched;
    }
    return (
      vehicle.routes?.[0] || {
        from: vehicle.fromLocation || "",
        to: vehicle.destination || "",
      }
    );
  };

  const enrichedVehicles = vehicles.flatMap((v, idx) => {
    const base = enrichVehicleWithDefaults(v, idx, serviceMode);
    if (serviceMode === "regular-route" || !base.routes || base.routes.length === 0) {
      return [{ ...base, cardKey: `${base.id}__${base.tripType || "default"}` }];
    }

    const groupedByTripType = new Map<string, VehicleRoute[]>();
    base.routes.forEach((rt) => {
      const normalizedTrip = normalizeTripTypeLabel(rt.tripType || base.tripType);
      const list = groupedByTripType.get(normalizedTrip) || [];
      list.push({ ...rt, tripType: normalizedTrip });
      groupedByTripType.set(normalizedTrip, list);
    });

    return Array.from(groupedByTripType.entries()).map(([tripTypeLabel, groupRoutes]) => {
      const firstRoute = groupRoutes[0];
      return {
        ...base,
        cardKey: `${base.id}__${tripTypeLabel}`,
        tripType: tripTypeLabel,
        routes: groupRoutes,
        fromLocation: firstRoute?.from || base.fromLocation,
        destination: firstRoute?.to || base.destination,
        price:
          Number(firstRoute?.price || 0) > 0
            ? String(firstRoute.price)
            : base.price,
      };
    });
  });

  // Compute unique vehicle types with frequency count (sorted highest count first)
  const vehicleTypeStats = (() => {
    const counts = new Map<string, { label: string; count: number }>();
    enrichedVehicles.forEach((v) => {
      const rawType = String(v.vehicle_type || v.vehicleType || "").trim();
      if (!rawType) return;
      const key = rawType.toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { label: rawType, count: 1 });
      }
    });
    return Array.from(counts.entries())
      .map(([key, val]) => ({ key, label: val.label, count: val.count }))
      .sort((a, b) => b.count - a.count);
  })();

  // Top 4 vehicle types by count for header pills
  const topVehicleTypeTabs = [
    { id: "all", label: "All Vehicles" },
    ...vehicleTypeStats.slice(0, 4).map((t) => ({ id: t.key, label: t.label })),
  ];

  // Unique vehicle names for sidebar KEYWORDS (max 8), scoped to active trip type & location filters
  const vehicleKeywords = (() => {
    const seen = new Set<string>();
    const names: string[] = [];
    const searchFrom = filter?.fromLocation?.trim().toLowerCase() || "";
    const searchTo = filter?.toLocation?.trim().toLowerCase() || "";
    const heroTrip =
      serviceMode !== "regular-route" && filter?.tripType
        ? String(filter.tripType).toLowerCase().replace(/[-_\s]/g, "")
        : "";
    const sidebarTrip = selectedTripType
      ? selectedTripType.toLowerCase().replace(/[-_\s]/g, "")
      : "";

    for (const v of enrichedVehicles) {
      const cardTrip = String(v.tripType || (v as any).trip_type || "")
        .toLowerCase()
        .replace(/[-_\s]/g, "");

      if (heroTrip) {
        if (heroTrip.includes("round") && !cardTrip.includes("round")) continue;
        if (heroTrip.includes("private") && !cardTrip.includes("private")) continue;
        if (heroTrip.includes("one") && !cardTrip.includes("one")) continue;
      }

      if (sidebarTrip) {
        if (sidebarTrip.includes("round") && !cardTrip.includes("round")) continue;
        if (sidebarTrip.includes("private") && !cardTrip.includes("private")) continue;
        if (sidebarTrip.includes("one") && !cardTrip.includes("one")) continue;
      }

      if (searchFrom || searchTo) {
        const vehicleRoutes: VehicleRoute[] =
          Array.isArray(v.routes) && v.routes.length > 0
            ? v.routes
            : v.fromLocation && v.destination
              ? [{ from: String(v.fromLocation), to: String(v.destination) }]
              : [];
        const hasMatchingRoute = vehicleRoutes.some((r) => {
          if (!r) return false;
          const rFrom = String(
            r.from ??
            (r as any).from_location ??
            (r as any).fromLocation ??
            (r as any).origin ??
            ""
          )
            .trim()
            .toLowerCase();
          const rTo = String(
            r.to ??
            (r as any).to_location ??
            (r as any).toLocation ??
            (r as any).destination ??
            ""
          )
            .trim()
            .toLowerCase();
          const matchesFrom = !searchFrom || (rFrom.length > 0 && rFrom.includes(searchFrom));
          const matchesTo = !searchTo || (rTo.length > 0 && rTo.includes(searchTo));
          return matchesFrom && matchesTo;
        });
        if (!hasMatchingRoute) continue;
      }

      const vName = String(v.name || v.title || "").trim();
      if (!vName) continue;
      const key = vName.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        names.push(vName);
        if (names.length >= 8) break;
      }
    }
    return names;
  })();

  // Dynamic vehicle classes from API (fallback to Economic, Comfort, Luxury if none in API)
  const dynamicVehicleClassOptions = (() => {
    const classMap = new Map<string, string>();
    vehicles.forEach((v) => {
      const rawClass = String(
        (v as any).vehicle_class || (v as any).vehicleClass || (v as any).class || ""
      ).trim();
      if (rawClass) {
        const key = rawClass.toLowerCase();
        if (!classMap.has(key)) classMap.set(key, rawClass);
      }
    });
    return classMap.size > 0
      ? Array.from(classMap.values())
      : ["Economic", "Comfort", "Luxury"];
  })();

  // ==========================================================
  // FILTER VEHICLES
  // ==========================================================

  const filteredVehicles = enrichedVehicles.filter((v) => {
    // 0. Hero Search Bar Filter (individually or combined multiple selection)
    if (filter) {
      // (a) Trip Type filter (One Way, Round Trip, Private) — applied to Vehicle Rental (regular routes support both One Way & Round Trip)
      if (filter.tripType && serviceMode !== "regular-route") {
        const selTrip = String(filter.tripType).toLowerCase().replace(/[-_\s]/g, "");
        const cardTrip = String(v.tripType || (v as any).trip_type || "")
          .toLowerCase()
          .replace(/[-_\s]/g, "");

        if (selTrip.includes("round")) {
          if (!cardTrip.includes("round")) return false;
        } else if (selTrip.includes("private")) {
          if (!cardTrip.includes("private")) return false;
        } else if (selTrip.includes("one")) {
          if (!cardTrip.includes("one")) return false;
        }
      }

      // (b) Route matching: From Location & To Location (Array of routes matching)
      const searchFrom = filter.fromLocation?.trim().toLowerCase();
      const searchTo = filter.toLocation?.trim().toLowerCase();

      const vehicleRoutes: VehicleRoute[] =
        Array.isArray(v.routes) && v.routes.length > 0
          ? v.routes
          : v.fromLocation && v.destination
            ? [{ from: String(v.fromLocation), to: String(v.destination) }]
            : [];

      const matchingRoutes = (searchFrom || searchTo)
        ? vehicleRoutes.filter((r) => {
          if (!r) return false;
          const rFrom = String(
            r.from ??
            (r as any).from_location ??
            (r as any).fromLocation ??
            (r as any).origin ??
            ""
          ).trim().toLowerCase();

          const rTo = String(
            r.to ??
            (r as any).to_location ??
            (r as any).toLocation ??
            (r as any).destination ??
            ""
          ).trim().toLowerCase();

          const matchesFrom = !searchFrom || (rFrom.length > 0 && rFrom.includes(searchFrom));
          const matchesTo = !searchTo || (rTo.length > 0 && rTo.includes(searchTo));
          return matchesFrom && matchesTo;
        })
        : vehicleRoutes;

      if ((searchFrom || searchTo) && matchingRoutes.length === 0) {
        return false;
      }

      // (c) Vehicle Type / Class filter
      if (filter.vehicleType) {
        const vt = filter.vehicleType.toLowerCase().trim();
        const typeStr = (v.type || "").toLowerCase();
        const modelStr = (v.vehicleType || v.vehicle_type || "").toLowerCase();
        const categoryStr = (v.category || (v as any).categoryLabel || "").toLowerCase();
        const nameStr = (v.name || v.title || "").toLowerCase();
        const classStr = ((v as any).vehicle_class || (v as any).vehicleClass || (v as any).class || "").toLowerCase();

        let matchesType = false;
        if (vt === "sedan") {
          matchesType =
            typeStr.includes("sedan") ||
            modelStr.includes("sedan") ||
            modelStr.includes("car") ||
            categoryStr.includes("sedan") ||
            nameStr.includes("sedan") ||
            nameStr.includes("dzire") ||
            nameStr.includes("corolla");
        } else if (vt === "suv") {
          matchesType =
            typeStr.includes("suv") ||
            typeStr.includes("4wd") ||
            typeStr.includes("4x4") ||
            modelStr.includes("suv") ||
            modelStr.includes("4wd") ||
            categoryStr.includes("suv") ||
            nameStr.includes("suv") ||
            nameStr.includes("scorpio") ||
            nameStr.includes("prado") ||
            nameStr.includes("s-presso") ||
            nameStr.includes("creta");
        } else if (vt === "hiace") {
          matchesType =
            typeStr.includes("van") ||
            typeStr.includes("hiace") ||
            typeStr.includes("heice") ||
            modelStr.includes("hiace") ||
            modelStr.includes("heice") ||
            categoryStr.includes("van") ||
            nameStr.includes("hiace") ||
            nameStr.includes("heice") ||
            nameStr.includes("van");
        } else if (vt === "bus") {
          matchesType =
            typeStr.includes("bus") ||
            typeStr.includes("coaster") ||
            modelStr.includes("bus") ||
            modelStr.includes("coaster") ||
            categoryStr.includes("bus") ||
            nameStr.includes("bus") ||
            nameStr.includes("coaster");
        } else {
          matchesType =
            classStr.includes(vt) ||
            typeStr.includes(vt) ||
            modelStr.includes(vt) ||
            categoryStr.includes(vt) ||
            nameStr.includes(vt);
        }

        if (!matchesType) return false;
      }

      // (d) Number of Passengers filter (checks vehicle capacity / total seats)
      if (filter.passengers) {
        const reqSeats = Number(filter.passengers);
        if (!isNaN(reqSeats) && reqSeats > 0) {
          const seatCap = Number(v.totalSeats || v.capacity || 0);
          if (seatCap < reqSeats) {
            return false;
          }
        }
      }

      // (e) Departure Date & Return Date filter (checks matching routes if available, else vehicle dates)
      if (filter.departureDate || filter.returnDate) {
        const dateRanges = matchingRoutes
          .filter((r) => r.availableFrom || r.availableTo)
          .map((r) => ({ from: r.availableFrom || "", to: r.availableTo || "" }));

        if (dateRanges.length > 0) {
          const matchesAnyRange = dateRanges.some((range) => {
            if (filter.departureDate) {
              if (range.from && filter.departureDate < range.from) return false;
              if (range.to && filter.departureDate > range.to) return false;
            }
            if (filter.returnDate) {
              if (range.to && filter.returnDate > range.to) return false;
            }
            return true;
          });
          if (!matchesAnyRange) return false;
        } else {
          if (filter.departureDate) {
            if (v.availableFrom && filter.departureDate < v.availableFrom) return false;
            if (v.availableTo && filter.departureDate > v.availableTo) return false;
          }
          if (filter.returnDate) {
            if (v.availableTo && filter.returnDate > v.availableTo) return false;
          }
        }
      }
    }

    // 1. Tab filter (by dynamic top vehicle types)
    if (activeTab !== "all") {
      const typeKey = String(v.vehicle_type || v.vehicleType || "").trim().toLowerCase();
      if (typeKey !== activeTab.toLowerCase()) {
        return false;
      }
    }

    // 2. Price filter (0 to 500,000 NPR)
    const priceNum = getVehiclePrice(v);
    const matchesPrice =
      priceNum === 0 || priceNum <= priceRange;

    // 3. Rating filter
    const rating = Math.round(Number(v.rating ?? 5));
    const matchesRating =
      selectedRating === 0 || rating === selectedRating;

    // 4. Keyword filter (matches vehicle name from sidebar KEYWORDS)
    const matchesKeywords =
      selectedKeywords.length === 0
        ? true
        : selectedKeywords.some((keyword) => {
          const kw = keyword.trim().toLowerCase();
          const vName = String(v.name || v.title || "").trim().toLowerCase();
          return vName === kw;
        });

    // 4b. Vehicle Class filter (for Vehicle Rental)
    const matchesVehicleClass =
      serviceMode !== "vehicle-rental" || selectedVehicleClasses.length === 0
        ? true
        : selectedVehicleClasses.some((cls) => {
          const clsLower = cls.toLowerCase();
          const vClass = String(
            (v as any).vehicle_class || (v as any).vehicleClass || (v as any).class || ""
          ).toLowerCase();
          const desc = (v.description || "").toLowerCase();
          const name = (v.name || v.title || "").toLowerCase();
          return vClass
            ? vClass.includes(clsLower)
            : desc.includes(clsLower) || name.includes(clsLower);
        });

    // 5. Sidebar Trip Type filter
    if (selectedTripType) {
      const tripStr = (v.tripType || "").toLowerCase().replace(/[-_\s]/g, "");
      if (selectedTripType === "one-way") {
        if (!tripStr.includes("one")) return false;
      } else if (selectedTripType === "round-trip") {
        if (!tripStr.includes("round")) return false;
      } else if (selectedTripType === "private") {
        if (!tripStr.includes("private")) return false;
      }
    }

    return matchesPrice && matchesRating && matchesKeywords && matchesVehicleClass;
  });

  // Pagination slice
  const totalPages = Math.ceil(filteredVehicles.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, filteredVehicles.length);
  const currentVehicles = filteredVehicles.slice(startIndex, endIndex);

  const handlePageChange = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    if (cardsTopRef.current) {
      const navOffset = 95;
      const elementPosition = cardsTopRef.current.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - navOffset;
      window.scrollTo({
        top: Math.max(0, offsetPosition),
        behavior: "smooth",
      });
    }
  };

  // ==========================================================
  // BOOK VEHICLE HANDLER
  // ==========================================================

  const handleBookVehicle = (
    vehicle: ReturnType<typeof enrichVehicleWithDefaults>,
    overrideRoute?: VehicleRoute
  ) => {
    const activeRoute = overrideRoute || getActiveRoute(vehicle);

    if (!isSessionValid()) {
      clearAuthSession();
      const returnUrl = `${location.pathname}${location.search}`;
      try {
        sessionStorage.setItem("post_login_redirect", returnUrl);
        sessionStorage.setItem(
          "pending_vehicle_booking",
          JSON.stringify({
            vehicleId: vehicle.id,
            serviceMode,
            selectedRoute: activeRoute,
          })
        );
      } catch {
        // Ignore storage errors
      }
      navigate("/login", {
        state: {
          from: returnUrl,
          vehicleId: vehicle.id,
          serviceMode,
          selectedRoute: activeRoute,
          openBooking: true,
        },
      });
      return;
    }

    const activePrice = getVehiclePrice(vehicle, activeRoute);

    // Raw unadjusted base vehicle price (before route multipliers)
    const rawVehicleBase =
      Number(
        String(vehicle.price ?? vehicle.price_per_day ?? vehicle.pricePerDay ?? 0).replace(/[^0-9.]/g, "")
      ) || 0;

    const routeLabel =
      activeRoute.from && activeRoute.to
        ? `${activeRoute.from} to ${activeRoute.to}`
        : activeRoute.from || activeRoute.to || "Custom Route";

    const isRegularRoute = serviceMode === "regular-route";
    const routeAvailableFrom = activeRoute.availableFrom || vehicle.availableFrom;
    const routeAvailableTo = activeRoute.availableTo || vehicle.availableTo;
    const routeTripType = activeRoute.tripType || vehicle.tripType;
    const regularStats = isRegularRoute ? getRegularRouteLiveStats(vehicle, activeRoute) : null;
    const routeTotalCapacity = isRegularRoute
      ? regularStats?.totalSeatsForDate || Number(vehicle.capacity) || 10
      : Number(vehicle.totalCapacity || vehicle.totalSeats) || 10;
    const routeAvailableSeats = isRegularRoute
      ? regularStats?.availableSeatsForDate ?? routeTotalCapacity
      : Number(vehicle.availableSeats) || routeTotalCapacity;

    let preloadedSeats: any[] | undefined;
    if (isRegularRoute) {
      const cachedDetail = getCachedVehicleDetail(vehicle.id);
      const cachedRrvList = Array.isArray(cachedDetail?.rental_route_vehicles)
        ? cachedDetail!.rental_route_vehicles!
        : [];
      const matchedRrv =
        cachedRrvList.find(
          (r) =>
            (activeRoute.rentalRouteVehicleId && Number(r.id) === Number(activeRoute.rentalRouteVehicleId)) ||
            (activeRoute.routeId && Number(r.route_id) === Number(activeRoute.routeId))
        ) || cachedRrvList.find((r) => Array.isArray(r.seats) && r.seats.length > 0);
      if (Array.isArray(matchedRrv?.seats)) {
        preloadedSeats = matchedRrv.seats;
      }
    }

    setSelectedBookingItem({
      id: String(vehicle.id),
      title: vehicle.name,
      location: `Route: ${routeLabel}`,
      duration: isRegularRoute
        ? activeRoute.startTime && activeRoute.endTime
          ? `${activeRoute.startTime} → ${activeRoute.endTime}`
          : vehicle.scheduleLabel || "Daily Schedule"
        : `Rental (${vehicle.noOfDays})`,
      price: String(activePrice),
      image: vehicle.images[0] || vehicle.image,
      type: serviceMode,
      category: isRegularRoute ? "Regular Route Vehicle" : "Vehicle Rental",
      bagsPerPerson: String(vehicle.bagsPerPerson),
      luggageWeightMax: String(vehicle.luggageWeightMax),
      vehicleRental: {
        serviceMode,
        tripType: routeTripType,
        totalSeats: routeTotalCapacity,
        totalCapacity: routeTotalCapacity,
        availableSeats: routeAvailableSeats,
        fromLocation: activeRoute.from,
        destination: activeRoute.to,
        selectedRoute: activeRoute.from && activeRoute.to ? routeLabel : "",
        routes: vehicle.routes,
        vehicleType: vehicle.vehicleType,
        fuelType: vehicle.fuelType,
        availableFrom: routeAvailableFrom,
        availableTo: routeAvailableTo,
        startTime: activeRoute.startTime || vehicle.startTime,
        endTime: activeRoute.endTime || vehicle.endTime,
        rentalId: activeRoute.rentalId,
        routeId: activeRoute.routeId,
        rentalRouteVehicleId: activeRoute.rentalRouteVehicleId,
        basePrice: rawVehicleBase > 0 ? rawVehicleBase : activePrice,
        ...(preloadedSeats ? { seats: preloadedSeats } : {}),
      },
    });

    setIsBookingModalOpen(true);
  };

  // ==========================================================
  // WHATSAPP INQUIRY
  // ==========================================================

  const handleWhatsAppInquiry = (vehicle: ReturnType<typeof enrichVehicleWithDefaults>) => {
    const activeRoute = getActiveRoute(vehicle);
    const priceNum = getVehiclePrice(vehicle, activeRoute);
    const priceFormatted = displayPrice(
      priceNum,
      selectedCurrency,
      nprPerOneDollar,
      nprPerOneINR
    );

    const activeFilterTrip = (filter?.tripType || selectedTripType || "").toLowerCase();
    const isRoundTripInquiry =
      (serviceMode === "regular-route" &&
        (activeFilterTrip.includes("round") || activeFilterTrip.includes("two"))) ||
      (serviceMode !== "regular-route" &&
        ((activeRoute.tripType || vehicle.tripType || "").toLowerCase().includes("round") ||
          (activeRoute.tripType || vehicle.tripType || "").toLowerCase().includes("two")));

    const routePart =
      activeRoute.from && activeRoute.to
        ? isRoundTripInquiry
          ? ` Selected Route: ${activeRoute.from} → ${activeRoute.to} → ${activeRoute.from}.`
          : ` Selected Route: ${activeRoute.from} to ${activeRoute.to}.`
        : "";
    const msg = encodeURIComponent(
      `Hello Trip Himalaya! I am inquiring about vehicle rental for "${vehicle.name}" (${vehicle.vehicleType} - ${vehicle.fuelType}).${routePart} Rate: ${priceFormatted}/day. Please share availability.`
    );

    window.open(
      `https://wa.me/9779851403761?text=${msg}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  // ==========================================================
  // LOADING / ERROR
  // ==========================================================

  if (loading) {
    return (
      <div className="py-20 text-center">
        <div className="w-12 h-12 border-4 border-[#2D1347] border-t-[#FF4FA3] rounded-full animate-spin mx-auto mb-4" />
        <p className="text-[#2D1347] font-bold text-base">Loading vehicles...</p>
      </div>
    );
  }

  // ==========================================================
  // PAGE RENDER
  // ==========================================================

  return (
    <div className="space-y-12">
      {/* Header & Filter Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-1">
        <div>
          <h3 className="text-2xl sm:text-3xl font-black text-[#2D1347] tracking-tight">
            {serviceMode === "regular-route"
              ? "Regular Route Vehicles"
              : "Vehicle Rental Service"}
          </h3>
          <p className="text-xs text-gray-500 font-medium mt-1">
            {serviceMode === "regular-route"
              ? "Fixed-schedule highway buses, HiAces & coaches across Nepal. Select a route and reserve your seat."
              : "Choose a vehicle category or filter by daily rate, ratings, and vehicle tags below."}
          </p>
        </div>

        {/* Filter Pills with Horizontal Scroll & Arrows */}
        <div className="relative max-w-full">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Left Scroll Arrow */}
            <button
              type="button"
              onClick={() => scrollPills("left")}
              disabled={!canScrollLeft}
              aria-label="Scroll vehicle categories left"
              className={`flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white border border-gray-200/80 shadow-2xs flex items-center justify-center transition-all cursor-pointer z-10 ${canScrollLeft
                ? "text-gray-700 hover:text-[#E11D48] hover:bg-pink-50 hover:border-pink-200 active:scale-95"
                : "text-gray-300 opacity-40 cursor-not-allowed"
                }`}
            >
              <ChevronLeft size={16} />
            </button>

            {/* Scrollable Container with subtle scrollbar */}
            <div
              ref={pillsScrollRef}
              className="flex items-center gap-2 overflow-x-auto scroll-smooth py-1 px-0.5 flex-1 whitespace-nowrap"
              style={{
                scrollbarWidth: "thin",
                scrollbarColor: "#CBD5E1 transparent",
              }}
            >
              {topVehicleTypeTabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-shrink-0 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${activeTab === tab.id
                    ? "bg-[#2D1347] text-white shadow-md"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Right Scroll Arrow */}
            <button
              type="button"
              onClick={() => scrollPills("right")}
              disabled={!canScrollRight}
              aria-label="Scroll vehicle categories right"
              className={`flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white border border-gray-200/80 shadow-2xs flex items-center justify-center transition-all cursor-pointer z-10 ${canScrollRight
                ? "text-gray-700 hover:text-[#E11D48] hover:bg-pink-50 hover:border-pink-200 active:scale-95"
                : "text-gray-300 opacity-40 cursor-not-allowed"
                }`}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Sidebar + Vehicle Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start" ref={cardsTopRef}>
        {/* Left Filter Sidebar */}
        <div className="lg:col-span-1">
          <VehicleSidebarFilter
            serviceMode={serviceMode}
            priceRange={priceRange}
            setPriceRange={setPriceRange}
            minPrice={0}
            maxPrice={50000}
            step={500}
            selectedRating={selectedRating}
            setSelectedRating={setSelectedRating}
            selectedKeywords={selectedKeywords}
            setSelectedKeywords={setSelectedKeywords}
            customKeywords={vehicleKeywords}
            vehicleClassOptions={dynamicVehicleClassOptions}
            selectedVehicleClasses={selectedVehicleClasses}
            setSelectedVehicleClasses={setSelectedVehicleClasses}
            selectedTripType={selectedTripType}
            setSelectedTripType={setSelectedTripType}
          />
        </div>

        {/* Right: Vehicle Cards List */}
        <div className="lg:col-span-3">


          {error && vehicles.length === 0 ? (
            <div className="bg-white rounded-3xl border border-red-100 p-12 text-center shadow-xs">
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <AlertCircle size={32} />
              </div>
              <p className="font-bold text-gray-700 text-base">{error}</p>
              <p className="text-gray-400 text-xs mt-1 mb-5">
                Please check your connection and try loading live vehicles again.
              </p>
              <button
                type="button"
                onClick={() => fetchVehicles(serviceMode)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
              >
                <RotateCcw size={14} />
                Retry
              </button>
            </div>
          ) : vehicles.length === 0 ? (
            <div className="bg-white rounded-3xl border border-gray-100 p-12 text-center shadow-xs">
              <div className="w-16 h-16 bg-pink-50 text-pink-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Car size={32} />
              </div>
              <p className="font-bold text-gray-700 text-base">
                No vehicles available at the moment.
              </p>
              <p className="text-gray-400 text-xs mt-1">
                Our live vehicle fleet is currently being updated. Please check back soon.
              </p>
            </div>
          ) : filteredVehicles.length === 0 ? (
            <div className="bg-white rounded-3xl border border-gray-100 p-12 text-center shadow-xs">
              <div className="w-16 h-16 bg-pink-50 text-pink-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Car size={32} />
              </div>
              <p className="font-bold text-gray-700 text-base">No vehicles found matching your search.</p>
              <p className="text-gray-400 text-xs mt-1 mb-5">Try broadening your route, vehicle type, or passenger count.</p>
              {onClearFilter && (
                <button
                  type="button"
                  onClick={onClearFilter}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
                >
                  <RotateCcw size={14} />
                  Reset Search Filters
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {currentVehicles.map((vehicle) => {
                const activeRoute = getActiveRoute(vehicle);
                const activePrice = getVehiclePrice(vehicle, activeRoute);
                const regularStats =
                  serviceMode === "regular-route"
                    ? getRegularRouteLiveStats(vehicle, activeRoute)
                    : null;
                const formattedStartingPrice =
                  activePrice > 0
                    ? displayPrice(
                      activePrice,
                      selectedCurrency,
                      nprPerOneDollar,
                      nprPerOneINR
                    )
                    : "Contact Us";

                return (
                  <div
                    key={getCardKey(vehicle)}
                    className="flex flex-col lg:flex-row bg-white rounded-3xl shadow-sm hover:shadow-lg border border-gray-100 transition-all duration-300 overflow-hidden group"
                  >
                    {/* LEFT: SLIDING IMAGE BOX */}
                    <div className="relative w-full lg:w-60 xl:w-72 h-56 sm:h-64 lg:h-auto min-h-[220px] self-stretch flex-shrink-0 overflow-hidden bg-gray-100 flex flex-col">
                      <VehicleImageSlider
                        images={vehicle.images}
                        alt={vehicle.name}
                        fuelType={vehicle.fuelType}
                        tripType={
                          serviceMode === "regular-route"
                            ? "Regular Route"
                            : activeRoute.tripType || vehicle.tripType
                        }
                      />
                    </div>

                    {/* RIGHT CONTAINER: Holds Top (Details + Pricing) & Bottom (Full-width Routes) */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      {/* TOP SECTION: Details on Left + Pricing on Right */}
                      <div className="flex flex-col lg:flex-row flex-1 min-w-0">
                        {/* VEHICLE DETAILS & SPECIFICATIONS */}
                        <div className="flex-1 min-w-0 p-4 sm:p-5 flex flex-col justify-between">
                          <div>
                            {/* Top row: Star Rating & Vehicle Type Badge */}
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <div className="flex items-center">
                                  {Array.from({ length: 5 }).map((_, i) => {
                                    const roundedRating = Math.round(Number(vehicle.rating ?? 5));
                                    return (
                                      <Star
                                        key={i}
                                        size={13}
                                        className={
                                          i < roundedRating
                                            ? "text-yellow-400 fill-yellow-400"
                                            : "text-gray-200 fill-gray-200"
                                        }
                                      />
                                    );
                                  })}
                                </div>
                                <span className="text-[11px] font-black text-gray-700">
                                  {Number(vehicle.rating || 5).toFixed(1)}
                                </span>
                              </div>

                              {/* Vehicle type like HiAce, 4wd SUVs */}
                              <span className="text-xs font-bold text-[#E91E63] bg-pink-50 px-2.5 py-0.5 rounded-full border border-pink-100 flex-shrink-0 whitespace-nowrap">
                                {vehicle.vehicleType}
                              </span>
                            </div>

                            {/* Vehicle Name */}
                            <div className="mb-1">
                              <h2 className="text-lg sm:text-xl font-extrabold text-[#200B3B] leading-snug truncate" title={vehicle.name}>
                                {vehicle.name}
                              </h2>
                            </div>

                            {/* Vehicle Details / Information */}
                            <p className="mb-2.5 text-xs text-gray-500 font-normal leading-relaxed line-clamp-2">
                              {stripDescription(vehicle.description, vehicle.name) ||
                                `${vehicle.vehicleType} with professional chauffeur service for reliable Nepal mountain highway and valley travel.`}
                            </p>

                            {/* Structured Specifications Grid: 3 Cards per Row */}
                            <div className="my-2">
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {/* 1. Schedule (Regular Route) or Days (Vehicle Rental) */}
                                <div className="p-2 rounded-xl bg-gray-50/90 border border-gray-100 flex flex-col justify-between min-w-0 overflow-hidden">
                                  <div className="flex items-center gap-1 text-[#8B2CFF] mb-0.5 min-w-0">
                                    <Clock size={11} className="flex-shrink-0" />
                                    <span className="text-[9px] font-bold uppercase tracking-tight text-gray-400 truncate">
                                      {serviceMode === "regular-route" ? "Schedule" : "Days"}
                                    </span>
                                  </div>
                                  <span
                                    className="font-bold text-gray-800 text-[11px] leading-snug break-words"
                                    title={
                                      serviceMode === "regular-route"
                                        ? activeRoute.startTime && activeRoute.endTime
                                          ? `${activeRoute.startTime} → ${activeRoute.endTime}`
                                          : vehicle.scheduleLabel
                                        : String(vehicle.noOfDays)
                                    }
                                  >
                                    {serviceMode === "regular-route"
                                      ? activeRoute.startTime && activeRoute.endTime
                                        ? `${activeRoute.startTime} → ${activeRoute.endTime}`
                                        : vehicle.scheduleLabel
                                      : vehicle.noOfDays}
                                  </span>
                                </div>

                                {/* 2. Seats (Vehicle Rental only; Regular Route shows Available Seats card) */}
                                {serviceMode !== "regular-route" && (
                                  <div className="p-2 rounded-xl bg-gray-50/90 border border-gray-100 flex flex-col justify-between min-w-0 overflow-hidden">
                                    <div className="flex items-center gap-1 text-[#8B2CFF] mb-0.5 min-w-0">
                                      <Users size={11} className="flex-shrink-0" />
                                      <span className="text-[9px] font-bold uppercase tracking-tight text-gray-400 truncate">
                                        Seats
                                      </span>
                                    </div>
                                    {vehicle.tripType?.toLowerCase() === "private" ? (
                                      <div className="flex flex-col gap-0.5 min-w-0">
                                        <span className="font-extrabold text-[#200B3B] text-[11px] leading-tight whitespace-nowrap truncate">
                                          {vehicle.totalSeats} Total
                                        </span>
                                      </div>
                                    ) : vehicle.availableSeats !== null && vehicle.availableSeats !== undefined ? (
                                      <div className="flex flex-col items-center gap-1.5 min-w-0">
                                        <span className="font-extrabold text-[#200B3B] text-[11px] leading-tight whitespace-nowrap">
                                          {vehicle.availableSeats} Available
                                        </span>
                                        <span className="text-[8.5px] font-extrabold text-purple-700 bg-purple-100/90 px-1.5 rounded leading-tight whitespace-nowrap">
                                          {vehicle.totalSeats} Total
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="flex flex-col gap-0.5 min-w-0">
                                        <span className="font-extrabold text-[#200B3B] text-[11px] leading-tight whitespace-nowrap truncate">
                                          {vehicle.totalSeats} Total
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* 2b. Available Seats (Separate card for Regular Route) */}
                                {serviceMode === "regular-route" && (() => {
                                  const availableCount = Number(regularStats?.availableSeatsForDate ?? vehicle.capacity ?? 0) || 0;
                                  const isSoldOut = availableCount <= 0;
                                  return (
                                    <div className="p-2 rounded-xl bg-gray-50/90 border border-gray-100 flex flex-col justify-between min-w-0 overflow-hidden">
                                      <div className={`flex items-center gap-1 mb-0.5 min-w-0 ${isSoldOut ? "text-red-500" : "text-emerald-600"}`}>
                                        <Users size={11} className="flex-shrink-0" />
                                        <span className="text-[9px] font-bold uppercase tracking-tight text-gray-400 truncate">
                                          Available Seats
                                        </span>
                                      </div>
                                      <span className={`font-extrabold text-[11px] leading-tight whitespace-nowrap truncate ${isSoldOut ? "text-red-600" : "text-emerald-700"}`}>
                                        {isSoldOut ? "0 Available" : `${availableCount} Available`}
                                      </span>
                                    </div>
                                  );
                                })()}

                                {/* 3. Bags per person */}
                                <div className="p-2 rounded-xl bg-gray-50/90 border border-gray-100 flex flex-col justify-between min-w-0 overflow-hidden">
                                  <div className="flex items-center gap-1 text-blue-600 mb-0.5 min-w-0">
                                    <Luggage size={11} className="flex-shrink-0" />
                                    <span className="text-[9px] font-bold uppercase tracking-tight text-gray-400 truncate" title="Bags per person">
                                      Bags per person
                                    </span>
                                  </div>
                                  <span className="font-bold text-gray-800 text-[11px] leading-tight truncate" title={String(vehicle.bagsPerPerson)}>
                                    {vehicle.bagsPerPerson}
                                  </span>
                                </div>

                                {/* 4. Max Luggage */}
                                <div className="p-2 rounded-xl bg-gray-50/90 border border-gray-100 flex flex-col justify-between min-w-0 overflow-hidden">
                                  <div className="flex items-center gap-1 text-blue-600 mb-0.5 min-w-0">
                                    <ShieldCheck size={11} className="flex-shrink-0" />
                                    <span className="text-[9px] font-bold uppercase tracking-tight text-gray-400 truncate" title="Max Luggage">
                                      Max Luggage
                                    </span>
                                  </div>
                                  <span className="font-bold text-gray-800 text-[11px] leading-tight truncate">
                                    {vehicle.luggageWeightMax}
                                  </span>
                                </div>

                                {/* 5. Vehicle Class (Vehicle Rental & Regular Route) */}
                                {vehicle.vehicleClass && (
                                  <div className="p-2 rounded-xl bg-gray-50/90 border border-gray-100 flex flex-col justify-between min-w-0 overflow-hidden">
                                    <div className="flex items-center gap-1 text-[#E91E63] mb-0.5 min-w-0">
                                      <Award size={11} className="flex-shrink-0" />
                                      <span className="text-[9px] font-bold uppercase tracking-tight text-gray-400 truncate" title="Class">
                                        Class
                                      </span>
                                    </div>
                                    <span
                                      className="font-bold text-gray-800 text-[11px] leading-tight truncate"
                                      title={vehicle.vehicleClass}
                                    >
                                      {vehicle.vehicleClass}
                                    </span>
                                  </div>
                                )}

                                {/* 6. Facilities (Vehicle Rental & Regular Route) */}
                                {vehicle.facilities &&
                                  vehicle.facilities.length > 0 && (
                                    <div className="p-2 rounded-xl bg-gray-50/90 border border-gray-100 flex flex-col justify-between min-w-0 overflow-hidden">
                                      <div className="flex items-center gap-1 text-emerald-600 mb-0.5 min-w-0">
                                        <Wind size={11} className="flex-shrink-0" />
                                        <span className="text-[9px] font-bold uppercase tracking-tight text-gray-400 truncate" title="Facilities">
                                          Facilities
                                        </span>
                                      </div>
                                      <span
                                        className="font-bold text-gray-800 text-[11px] leading-tight truncate"
                                        title={vehicle.facilities.join(", ")}
                                      >
                                        {vehicle.facilities.join(", ")}
                                      </span>
                                    </div>
                                  )}
                              </div>
                            </div>

                            {/* Available Dates Badge */}
                            {(activeRoute.availableFrom || activeRoute.availableTo || vehicle.availableFrom || vehicle.availableTo) && (
                              <div className="flex flex-wrap items-center gap-2 mt-2">
                                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pink-50/90 border border-pink-100 text-[#2D1347]">
                                  <Calendar size={12} className="text-[#E91E63] flex-shrink-0" />
                                  <span className="text-[10px] font-bold text-gray-500 uppercase tracking-tight flex-shrink-0">Available Dates:</span>
                                  <span className="font-extrabold text-[#E91E63] text-[11px] whitespace-nowrap truncate">
                                    {(activeRoute.availableFrom || vehicle.availableFrom) && (activeRoute.availableTo || vehicle.availableTo)
                                      ? `${normalizeDateStr(activeRoute.availableFrom || vehicle.availableFrom)} to ${normalizeDateStr(activeRoute.availableTo || vehicle.availableTo)}`
                                      : normalizeDateStr(activeRoute.availableFrom || activeRoute.availableTo || vehicle.availableFrom || vehicle.availableTo)}
                                  </span>
                                </div>
                              </div>
                            )}

                            {/* Routes inside middle details column */}
                            {vehicle.routes && vehicle.routes.length > 0 && (
                              <div className="mt-2.5">
                                <div className={`grid gap-2 ${vehicle.routes.length === 1
                                  ? "grid-cols-1"
                                  : vehicle.routes.length === 2
                                    ? "grid-cols-1 sm:grid-cols-2"
                                    : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
                                  }`}>
                                  {vehicle.routes.map((rt, idx) => {
                                    const isSelected =
                                      activeRoute.from.toLowerCase() === rt.from.toLowerCase() &&
                                      activeRoute.to.toLowerCase() === rt.to.toLowerCase();
                                    const activeFilterTrip = (filter?.tripType || selectedTripType || "").toLowerCase();
                                    const tripNorm = (rt.tripType || vehicle.tripType || "").toLowerCase();
                                    const isRoundTrip =
                                      (serviceMode === "regular-route" &&
                                        (activeFilterTrip.includes("round") || activeFilterTrip.includes("two"))) ||
                                      (serviceMode !== "regular-route" &&
                                        (tripNorm.includes("round") || tripNorm.includes("two")));
                                    const routeTitleText = isRoundTrip
                                      ? `${rt.from} → ${rt.to} → ${rt.from}`
                                      : `${rt.from} → ${rt.to}`;

                                    return (
                                      <button
                                        key={idx}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleSelectRoute(getCardKey(vehicle), rt);
                                        }}
                                        className={`w-full inline-flex items-center justify-center gap-1.5 text-[10.5px] sm:text-[11px] font-bold px-3 py-2 rounded-xl border transition-all cursor-pointer ${isSelected
                                          ? "bg-[#200B3B] text-white border-[#200B3B] ring-2 ring-[#E91E63]/40 shadow-sm"
                                          : "bg-white text-[#200B3B] border-purple-200 hover:bg-purple-50 hover:border-purple-300 shadow-2xs"
                                          }`}
                                        title={`Select route: ${routeTitleText}`}
                                      >
                                        <MapPin size={11} className={`flex-shrink-0 ${isSelected ? "text-[#FF4FA3]" : "text-[#E91E63]"}`} />
                                        <span className="whitespace-nowrap truncate">
                                          {rt.from}{" "}
                                          <span className={`font-black ${isSelected ? "text-[#FF4FA3]" : "text-[#E91E63]"}`}>➔</span>{" "}
                                          {rt.to}
                                          {isRoundTrip && (
                                            <>
                                              {" "}
                                              <span className={`font-black ${isSelected ? "text-[#FF4FA3]" : "text-[#E91E63]"}`}>➔</span>{" "}
                                              {rt.from}
                                            </>
                                          )}
                                        </span>
                                        {isSelected && (
                                          <span className="flex-shrink-0 font-black text-[#FF4FA3] ml-0.5">✓</span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* RIGHT: PRICING & BOOK NOW BUTTON */}
                        <div className="w-full lg:w-44 xl:w-48 p-3.5 sm:p-4 flex flex-col items-center justify-center border-t lg:border-t-0 lg:border-l border-gray-100 flex-shrink-0 text-center bg-white">
                          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                            STARTING FROM
                          </span>

                          <p className="text-2xl sm:text-3xl font-black text-[#E91E63] my-1">
                            {formattedStartingPrice}
                          </p>

                          <span className="text-[9px] text-gray-400 font-medium mb-4">
                            {serviceMode === "regular-route"
                              ? "per person"
                              : vehicle.tripType?.toLowerCase() === "private"
                                ? "per day"
                                : vehicle.tripType?.toLowerCase().includes("round") ||
                                  vehicle.tripType?.toLowerCase().includes("two")
                                  ? "round trip"
                                  : "per trip"}
                          </span>

                          {/* BOOK NOW Button */}
                          <button
                            type="button"
                            onClick={() => handleBookVehicle(vehicle)}
                            className="w-full py-2.5 px-4 rounded-full text-xs font-bold uppercase tracking-wider bg-[#200B3B] hover:bg-[#2D1347] text-white shadow-xs hover:shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95"
                          >
                            BOOK NOW
                          </button>

                          {/* WhatsApp Button (below BOOK NOW) */}
                          <button
                            type="button"
                            onClick={() => handleWhatsAppInquiry(vehicle)}
                            className="w-full mt-2 py-2.5 px-4 rounded-full text-xs font-bold uppercase tracking-wider bg-[#25D366] hover:bg-[#20bd5a] text-white shadow-xs hover:shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95 flex items-center justify-center gap-1.5"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" /><path d="M12 0C5.373 0 0 5.373 0 12c0 2.134.558 4.133 1.532 5.869L.054 23.447a.5.5 0 0 0 .614.614l5.578-1.478A11.95 11.95 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.823 9.823 0 0 1-5.012-1.375l-.36-.214-3.31.877.877-3.31-.214-.36A9.823 9.823 0 0 1 2.182 12C2.182 6.57 6.57 2.182 12 2.182S21.818 6.57 21.818 12 17.43 21.818 12 21.818z" /></svg>
                            WhatsApp
                          </button>

                          {/* Short Note: Admin seat assignment verification (only for Regular Route, hidden in Vehicle Rental & Private) */}
                          {serviceMode === "regular-route" &&
                            vehicle.tripType?.toLowerCase() !== "private" && (
                              <div className="mt-2.5 p-1.5 px-2 rounded-xl bg-purple-50/80 border border-purple-100 text-[8px] text-[#3B145C] leading-snug text-left flex items-start gap-1">
                                <Info size={9.5} className="text-[#8B2CFF] flex-shrink-0 mt-0.5" />
                                <span>
                                  Admin will assign seats after verification or contact for seat number verification after successful booking.
                                </span>
                              </div>
                            )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Pagination */}
              {totalPages > 0 && (
                <div className="mt-4 flex flex-col sm:flex-row justify-between items-center gap-4 pt-4 border-t border-gray-100">
                  <div className="text-gray-500 font-semibold text-sm">
                    SHOWING{" "}
                    <span className="text-[#E91E63] font-bold">
                      {filteredVehicles.length === 0 ? 0 : startIndex + 1}-{endIndex}
                    </span>{" "}
                    OF <span className="text-[#E91E63] font-bold">{filteredVehicles.length}</span>
                  </div>

                  {/* Pagination Buttons */}
                  <div className="flex items-center gap-1.5">
                    {totalPages > 1 && (
                      <button
                        type="button"
                        onClick={() => handlePageChange(currentPage - 1)}
                        disabled={currentPage === 1}
                        aria-label="Previous Page"
                        className={`px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${currentPage === 1
                          ? "text-gray-300 cursor-not-allowed bg-gray-50"
                          : "text-gray-600 bg-gray-100 hover:bg-pink-50 hover:text-[#E91E63] cursor-pointer active:scale-95"
                          }`}
                      >
                        <ChevronLeft size={14} />
                        <span className="hidden sm:inline">Prev</span>
                      </button>
                    )}

                    {Array.from({ length: totalPages }).map((_, idx) => {
                      const pageNum = idx + 1;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => handlePageChange(pageNum)}
                          className={`w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${currentPage === pageNum
                            ? "bg-[#2D1347] text-white shadow-xs"
                            : "text-gray-600 bg-gray-100 hover:bg-pink-50 hover:text-[#E91E63]"
                            }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}

                    {totalPages > 1 && (
                      <button
                        type="button"
                        onClick={() => handlePageChange(currentPage + 1)}
                        disabled={currentPage === totalPages}
                        aria-label="Next Page"
                        className={`px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${currentPage === totalPages
                          ? "text-gray-300 cursor-not-allowed bg-gray-50"
                          : "text-gray-600 bg-gray-100 hover:bg-pink-50 hover:text-[#E91E63] cursor-pointer active:scale-95"
                          }`}
                      >
                        <span className="hidden sm:inline">Next</span>
                        <ChevronRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          POPULAR ROUTES TABLE — TEMPORARILY HIDDEN (DO NOT REMOVE OR DELETE)
          User requested keeping this entire section commented out without
          deleting any code so it can be re-shown later whenever required.
          (Also keep `POPULAR_ROUTES` and `formatPrice` intact above.)
         ===================================================================== */}
      {/*
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 border border-gray-100 shadow-sm">
        <span className="text-[#E11D48] font-black uppercase tracking-[0.2em] text-[10px] sm:text-xs block mb-1">
          FIXED HIGHWAY FARES
        </span>
        <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-[#2D1347] tracking-tight mb-4 sm:mb-6">
          Popular Tourist Route Fares (Fuel &amp; Driver Included)
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-[#2D1347] font-black text-[11px] uppercase tracking-wider">
                <th className="pb-3 pr-4">Route &amp; Destination</th>
                <th className="pb-3 px-3">Distance &amp; Time</th>
                <th className="pb-3 px-3">Recommended Vehicle</th>
                <th className="pb-3 pl-3 text-right">Fixed Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {POPULAR_ROUTES.map((route, i) => (
                <tr key={i} className="hover:bg-pink-50/30 transition-colors">
                  <td className="py-3.5 pr-4">
                    <strong className="text-[#2D1347] block font-extrabold">
                      {route.route}
                    </strong>
                    <span className="text-[11px] text-gray-500 font-medium">
                      Stops: {route.stops}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 font-semibold text-gray-600 whitespace-nowrap">
                    {route.distance}
                  </td>
                  <td className="py-3.5 px-3 font-bold text-purple-900">
                    {route.popularVehicle}
                  </td>
                  <td className="py-3.5 pl-3 text-right">
                    <span className="font-black text-sm text-[#E11D48] bg-pink-50 px-3 py-1 rounded-xl inline-block">
                      {formatPrice(route.priceUSD)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      */}

      {/* Safety Section */}
      <div className="bg-gradient-to-br from-[#2D1347] via-[#3B145C] to-[#2D1347] text-white rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-10 shadow-xl">
        <div className="max-w-3xl mb-6 sm:mb-8">
          <span className="text-[#FF4FA3] font-black uppercase tracking-[0.2em] text-[10px] sm:text-xs block mb-1">
            SAFE &amp; COMFORTABLE TRAVEL
          </span>
          <h3 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight">
            Reliable Vehicles for Nepal's Roads
          </h3>
          <p className="text-gray-300 text-xs sm:text-sm mt-2 font-medium">
            Travel with professional drivers and well-maintained vehicles suitable for city, highway, and mountain routes.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 sm:gap-5">
          {[
            {
              icon: ShieldCheck,
              title: "Professional Drivers",
              desc: "Experienced and licensed chauffeurs familiar with Nepal's highways and mountain passes.",
            },
            {
              icon: Gauge,
              title: "Highway-Ready Fleet",
              desc: "Regular mechanical checks, excellent suspension, and all-terrain tires for maximum comfort.",
            },
            {
              icon: Wind,
              title: "Climate Controlled",
              desc: "Fully functioning AC and heating systems for comfort across tropical valleys and alpine altitudes.",
            },
          ].map((item, i) => {
            const Icon = item.icon;
            return (
              <div
                key={i}
                className="bg-white/5 backdrop-blur-md rounded-2xl p-5 border border-white/10"
              >
                <div className="w-10 h-10 rounded-xl bg-gradient-to-r from-[#FF4FA3] to-[#8B2CFF] flex items-center justify-center text-white mb-3 shadow-md">
                  <Icon size={20} />
                </div>
                <h4 className="font-bold text-white text-sm mb-1">{item.title}</h4>
                <p className="text-gray-300 text-xs leading-relaxed font-medium">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dynamic FAQ Section */}
      <DynamicFaqSection
        targetType="service"
        targetId="vehicle-rental"
        defaultFaqs={VEHICLE_FAQS}
        title="Vehicle Rental FAQ"
        subtitle="Important details regarding chauffeur services and highway routes"
      />

      {/* Vehicle Rental Booking Modal */}
      <VehicleRentalBookingModal
        item={selectedBookingItem}
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
      />
    </div>
  );
};

export default VehicleRentalDetailContent;