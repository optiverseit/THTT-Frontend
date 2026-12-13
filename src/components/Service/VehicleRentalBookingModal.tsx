import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Calendar,
  Users,
  Phone,
  Mail,
  User,
  MapPin,
  CheckCircle2,
  BadgeCheck,
  AlertCircle,
  Copy,
  Check,
  MessageCircle,
  Printer,
  Globe,
  MessageSquare,
  UploadCloud,
  FileText,
  Trash2,
  Clock,
  Send,
  Compass,
} from "lucide-react";
import THTTLogo from "../../assets/images/Logo.png";
import { COUNTRY_CODES, isoToFlag } from "../../utils/countrycodes";
import { PaymentMethod } from "../reusable/PaymentMethod";
import { useGlobalCurrency, displayPrice } from "../../context/CurrencyContext";
import {
  createBooking,
  initiatePayment,
  getVehicleById,
  getCachedVehicleDetail,
  setCachedVehicleDetail,
  getTravelPurposes,
  type BackendVehicleSeat,
  type BackendTravelPurpose,
} from "../../api/BackendApi";

export interface VehicleBookingItem {
  id?: string;
  title: string;
  duration?: string;
  location?: string;
  price?: string;
  image?: string;
  type?: string;
  category?: string;
  vehicleRental?: {
    serviceMode?: "vehicle-rental" | "regular-route";
    tripType?: string;
    totalSeats?: number;
    totalCapacity?: number;
    availableSeats?: number;
    fromLocation?: string;
    destination?: string;
    selectedRoute?: string;
    routes?: { from: string; to: string; price?: number | string }[];
    vehicleType?: string;
    fuelType?: string;
    availableFrom?: string;
    availableTo?: string;
    startTime?: string;
    endTime?: string;
    rentalId?: number;
    routeId?: number;
    rentalRouteVehicleId?: number;
    basePrice?: number;
    seats?: BackendVehicleSeat[];
  };
  bagsPerPerson?: string;
  luggageWeightMax?: string;
}

export interface VehicleRentalBookingModalProps {
  item: VehicleBookingItem | null;
  isOpen: boolean;
  onClose: () => void;
}

const SEAT_HOLD_DURATION_MS = 5 * 60 * 1000; // 5 minutes
const SEAT_HOLDS_STORAGE_KEY = "thtt_seat_holds_v1";
const SEAT_HOLDS_CHANNEL = "thtt_seat_holds_channel";

const getLocalTodayStr = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getLocalTomorrowStr = (): string => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const y = tomorrow.getFullYear();
  const m = String(tomorrow.getMonth() + 1).padStart(2, "0");
  const d = String(tomorrow.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const parseStartTimeTo24h = (timeStr?: string): { hours: number; minutes: number } | null => {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = parseInt(match12[2], 10);
    const period = match12[3].toUpperCase();
    if (period === "PM" && hours < 12) hours += 12;
    if (period === "AM" && hours === 12) hours = 0;
    return { hours, minutes };
  }
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    return {
      hours: parseInt(match24[1], 10),
      minutes: parseInt(match24[2], 10),
    };
  }
  return null;
};

// Returns true when current local time is within 30 minutes before today's departure startTime (or past it)
const isTodayPastDepartureCutoff = (startTimeStr?: string, cutoffMinutes = 30): boolean => {
  const parsed = parseStartTimeTo24h(startTimeStr);
  if (!parsed) return false;
  const now = new Date();
  const departure = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    parsed.hours,
    parsed.minutes,
    0,
    0
  );
  const cutoffMs = departure.getTime() - cutoffMinutes * 60 * 1000;
  return now.getTime() >= cutoffMs;
};

interface SeatHoldEntry {
  holderId: string;
  expiresAt: number;
}

const getSessionHolderId = (): string => {
  if (typeof window === "undefined") return "server";
  let id = sessionStorage.getItem("thtt_seat_holder_id");
  if (!id) {
    id = `holder_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    sessionStorage.setItem("thtt_seat_holder_id", id);
  }
  return id;
};

const readActiveSeatHolds = (): Record<string, SeatHoldEntry> => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SEAT_HOLDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SeatHoldEntry>;
    const now = Date.now();
    const active: Record<string, SeatHoldEntry> = {};
    let changed = false;
    Object.entries(parsed).forEach(([seatId, entry]) => {
      if (entry && typeof entry.expiresAt === "number" && entry.expiresAt > now) {
        active[seatId] = entry;
      } else {
        changed = true;
      }
    });
    if (changed) {
      localStorage.setItem(SEAT_HOLDS_STORAGE_KEY, JSON.stringify(active));
    }
    return active;
  } catch {
    return {};
  }
};

const writeActiveSeatHolds = (holds: Record<string, SeatHoldEntry>) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SEAT_HOLDS_STORAGE_KEY, JSON.stringify(holds));
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(SEAT_HOLDS_CHANNEL);
      ch.postMessage({ type: "SYNC_HOLDS", holds });
      ch.close();
    }
  } catch {
    // ignore storage errors
  }
};

const formatHoldCountdown = (ms: number): string => {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

const formatSeatDisplayName = (seatName: string): string => {
  return String(seatName || "").replace(/^S\d+-/i, "").trim() || String(seatName || "");
};

const calcInclusiveDays = (fromStr?: string, toStr?: string): number => {
  if (!fromStr || !toStr || toStr < fromStr) return 1;
  const [fy, fm, fd] = fromStr.split("-").map(Number);
  const [ty, tm, td] = toStr.split("-").map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 1;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  const diff = Math.round((toUtc - fromUtc) / 86400000) + 1;
  return Math.min(90, Math.max(1, diff));
};

const addDaysToDateStr = (fromStr: string, days: number): string => {
  const [fy, fm, fd] = fromStr.split("-").map(Number);
  if (!fy || !fm || !fd) return "";
  const dt = new Date(Date.UTC(fy, fm - 1, fd + Math.max(0, days - 1)));
  return dt.toISOString().split("T")[0];
};

export const VehicleRentalBookingModal: React.FC<VehicleRentalBookingModalProps> = ({
  item,
  isOpen,
  onClose,
}) => {
  const { selectedCurrency, nprPerOneDollar, nprPerOneINR } = useGlobalCurrency();

  const [currentStep, setCurrentStep] = useState<"form" | "payment" | "submitted">("form");
  const [submissionId, setSubmissionId] = useState("");
  const [submittedAt, setSubmittedAt] = useState("");
  const [copied, setCopied] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "unpaid">("unpaid");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<"esewa" | "pay_later">("esewa");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [errorTarget, setErrorTarget] = useState("");
  const [bookingId, setBookingId] = useState<number | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const errorBannerRef = useRef<HTMLDivElement>(null);
  const bookingCreatedRef = useRef(false);

  // Regular route seat selection state
  const [allRouteSeats, setAllRouteSeats] = useState<BackendVehicleSeat[]>([]);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [selectedSeatIds, setSelectedSeatIds] = useState<number[]>([]);
  const [returnSelectedSeatIds, setReturnSelectedSeatIds] = useState<number[]>([]);
  const [returnPassengersCount, setReturnPassengersCount] = useState(1);
  const [requestExtraSeats, setRequestExtraSeats] = useState(false);
  const [heldSeatsMap, setHeldSeatsMap] = useState<Record<string, SeatHoldEntry>>(() =>
    readActiveSeatHolds()
  );
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const sessionHolderId = useRef<string>(getSessionHolderId()).current;

  // Selected route string for this booking (e.g. "Kathmandu to Pokhara")
  const [selectedRoute, setSelectedRoute] = useState<string>("");

  // Travel purpose state (required by backend when booking_type === "VEHICLE")
  const [travelPurposes, setTravelPurposes] = useState<BackendTravelPurpose[]>([]);
  const [selectedTravelPurposeId, setSelectedTravelPurposeId] = useState<string>("");
  const [travelPurposesLoading, setTravelPurposesLoading] = useState(false);

  const vInfo = item?.vehicleRental;
  const isRegularRoute =
    vInfo?.serviceMode === "regular-route" || item?.type === "regular-route";
  const tripType = isRegularRoute
    ? vInfo?.tripType || "Regular Route"
    : vInfo?.tripType || "One Way";
  const isRegularRoundTrip = isRegularRoute && tripType.toLowerCase().includes("round");
  const isPrivateTrip = !isRegularRoute && tripType.toLowerCase() === "private";
  const isRentalTwoWay =
    !isRegularRoute &&
    !isPrivateTrip &&
    (tripType.toLowerCase().includes("round") || tripType.toLowerCase().includes("two"));
  const isRentalOneWay = !isRegularRoute && !isPrivateTrip && !isRentalTwoWay;
  const isRoundTrip = isRegularRoute ? isRegularRoundTrip : isRentalTwoWay;
  const showToDate = isRegularRoute ? isRegularRoundTrip : isRentalTwoWay || isPrivateTrip;
  const totalSeats = Number(vInfo?.totalCapacity || vInfo?.totalSeats) || 10;
  const availableSeats = Number(vInfo?.availableSeats) || totalSeats;
  const maxSeatsSelectable = isPrivateTrip ? totalSeats : Math.max(1, availableSeats);

  const [passengersCount, setPassengersCount] = useState(1);
  const [rentalDays, setRentalDays] = useState(1);
  const [formData, setFormData] = useState({
    fullName: "",
    nationality: "",
    email: "",
    phoneCode: "+977",
    phone: "",
    travelDateFrom: vInfo?.availableFrom || "",
    travelDateTo: vInfo?.availableTo || "",
    travelDate: vInfo?.availableFrom || "",
    pickupAddress: "",
    specialNotes: "",
    termsAgreed: false,
  });

  const releaseMySeatHolds = (seatIdsToRelease?: number[]) => {
    const current = readActiveSeatHolds();
    let changed = false;
    Object.entries(current).forEach(([key, entry]) => {
      const matchHolder = entry.holderId === sessionHolderId;
      const matchId = !seatIdsToRelease || seatIdsToRelease.includes(Number(key));
      if (matchHolder && matchId) {
        delete current[key];
        changed = true;
      }
    });
    if (changed) {
      writeActiveSeatHolds(current);
      setHeldSeatsMap(current);
    }
  };

  // Sync seat holds across tabs and tick 1s countdown while modal is open on the form step
  useEffect(() => {
    if (!isOpen || !isRegularRoute || currentStep !== "form") return;

    const syncHolds = () => {
      const active = readActiveSeatHolds();
      setHeldSeatsMap(active);
      setNowTs(Date.now());
      // Auto-deselect any seat whose 5-minute hold expired (only before booking is created)
      if (!bookingId && !bookingCreatedRef.current) {
        setSelectedSeatIds((prev) => {
          if (prev.length === 0) return prev;
          const stillHeld = prev.filter((id) => {
            const entry = active[String(id)];
            return entry && entry.holderId === sessionHolderId && entry.expiresAt > Date.now();
          });
          if (stillHeld.length !== prev.length) {
            setFormError("Your 5-minute seat hold expired. Please re-select available seats.");
          }
          return stillHeld;
        });
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === SEAT_HOLDS_STORAGE_KEY) syncHolds();
    };
    window.addEventListener("storage", handleStorage);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(SEAT_HOLDS_CHANNEL);
      bc.onmessage = () => syncHolds();
    }

    const timer = setInterval(syncHolds, 1000);

    return () => {
      window.removeEventListener("storage", handleStorage);
      if (bc) bc.close();
      clearInterval(timer);
    };
  }, [isOpen, isRegularRoute, currentStep, bookingId, sessionHolderId]);

  // Release my holds when modal closes
  useEffect(() => {
    if (!isOpen) {
      releaseMySeatHolds();
    }
  }, [isOpen]);

  // Reset and sync state when modal opens
  useEffect(() => {
    if (isOpen) {
      bookingCreatedRef.current = false;
      setCurrentStep("form");
      setBookingId(null);

      setSubmissionId("");
      setSubmittedAt("");
      setCopied(false);
      setPaymentStatus("unpaid");
      setSelectedPaymentMethod("esewa");
      setIsProcessingPayment(false);
      setIsSubmitting(false);
      setFormError("");
      setUploadedFiles([]);
      setSelectedSeatIds([]);
      setReturnSelectedSeatIds([]);
      setReturnPassengersCount(1);
      setRequestExtraSeats(false);
      setAllRouteSeats([]);
      setPassengersCount(1);
      setRentalDays(1);
      // Initialize selected route from the item passed in (the user's selected route on the card)
      setSelectedRoute(vInfo?.selectedRoute || "");
      setSelectedTravelPurposeId("");
      const localToday = getLocalTodayStr();
      const earliestDay =
        isRegularRoute && isTodayPastDepartureCutoff(vInfo?.startTime, 30)
          ? getLocalTomorrowStr()
          : localToday;
      const minBookableDate =
        vInfo?.availableFrom && vInfo.availableFrom > earliestDay
          ? vInfo.availableFrom
          : earliestDay;
      const defaultFrom =
        vInfo?.availableTo && minBookableDate > vInfo.availableTo
          ? vInfo?.availableFrom || ""
          : minBookableDate;
      setFormData({
        fullName: "",
        nationality: "",
        email: "",
        phoneCode: "+977",
        phone: "",
        travelDateFrom: defaultFrom,
        travelDateTo: isPrivateTrip ? defaultFrom : "",
        travelDate: defaultFrom,
        pickupAddress: "",
        specialNotes: "",
        termsAgreed: false,
      });
    }
  }, [isOpen, item?.id, vInfo?.availableFrom, vInfo?.availableTo, vInfo?.selectedRoute]);

  // Fetch active travel purposes when modal opens (required for VEHICLE bookings)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setTravelPurposesLoading(true);
    getTravelPurposes()
      .then((res) => {
        if (cancelled) return;
        const raw = res?.data?.data ?? res?.data ?? [];
        const list: BackendTravelPurpose[] = Array.isArray(raw) ? raw : [];
        const active = list.filter(
          (p) => !p.status || String(p.status).toUpperCase() === "ACTIVE"
        );
        const finalList = active.length > 0 ? active : list;
        setTravelPurposes(finalList);
        if (finalList.length > 0) {
          setSelectedTravelPurposeId((prev) => prev || String(finalList[0].id));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("Failed to fetch travel purposes:", err);
        }
      })
      .finally(() => {
        if (!cancelled) setTravelPurposesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Fetch live seat inventory for Regular Route Vehicles (instant from cache + silent background refresh)
  useEffect(() => {
    if (!isOpen || !isRegularRoute || !item?.id) return;
    let cancelled = false;

    const getPreloadedSeats = (): BackendVehicleSeat[] => {
      if (Array.isArray(vInfo?.seats) && vInfo.seats.length > 0) {
        return vInfo.seats;
      }
      const cached = getCachedVehicleDetail(item.id!);
      const cachedRrvList = Array.isArray(cached?.rental_route_vehicles)
        ? cached!.rental_route_vehicles!
        : [];
      const matched =
        cachedRrvList.find(
          (r) =>
            (vInfo?.rentalRouteVehicleId && Number(r.id) === Number(vInfo.rentalRouteVehicleId)) ||
            (vInfo?.routeId && Number(r.route_id) === Number(vInfo.routeId))
        ) || cachedRrvList.find((r) => Array.isArray(r.seats) && r.seats.length > 0);
      return Array.isArray(matched?.seats) ? matched.seats : [];
    };

    const syncDefaultDateForSeats = (seats: BackendVehicleSeat[]) => {
      if (seats.length === 0) return;
      setFormData((prev) => {
        const currentDate = prev.travelDateFrom || prev.travelDate;
        const hasCurrent = currentDate && seats.some((s) => s.travel_date === currentDate);
        if (hasCurrent) return prev;
        const firstAvailableSeat = seats.find((s) => !s.is_booked) || seats[0];
        if (!firstAvailableSeat?.travel_date) return prev;
        return {
          ...prev,
          travelDateFrom: firstAvailableSeat.travel_date,
          travelDate: firstAvailableSeat.travel_date,
        };
      });
    };

    const preloaded = getPreloadedSeats();
    if (preloaded.length > 0) {
      setAllRouteSeats(preloaded);
      syncDefaultDateForSeats(preloaded);
      setSeatsLoading(false);
    } else {
      setSeatsLoading(true);
    }

    const loadSeats = async () => {
      try {
        const res = await getVehicleById(item.id!);
        const vehicleDetail = res?.data?.data || res?.data;
        if (vehicleDetail && vehicleDetail.id) {
          setCachedVehicleDetail(item.id!, vehicleDetail);
        }
        const rrvList: any[] = Array.isArray(vehicleDetail?.rental_route_vehicles)
          ? vehicleDetail.rental_route_vehicles
          : [];
        const matchedRrv =
          rrvList.find(
            (r) =>
              (vInfo?.rentalRouteVehicleId && Number(r.id) === Number(vInfo.rentalRouteVehicleId)) ||
              (vInfo?.routeId && Number(r.route_id) === Number(vInfo.routeId))
          ) || rrvList.find((r) => Array.isArray(r.seats) && r.seats.length > 0);

        const seats: BackendVehicleSeat[] = Array.isArray(matchedRrv?.seats)
          ? matchedRrv.seats
          : [];
        if (!cancelled) {
          setAllRouteSeats(seats);
          syncDefaultDateForSeats(seats);
        }
      } catch (err) {
        console.error("Failed to fetch vehicle seats:", err);
      } finally {
        if (!cancelled) setSeatsLoading(false);
      }
    };
    loadSeats();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isRegularRoute, item?.id, vInfo?.rentalRouteVehicleId, vInfo?.routeId]);

  if (!isOpen || !item) return null;

  const isSeatHeldByOther = (seat: BackendVehicleSeat): boolean => {
    // 1. Backend hold flag (if backend provides is_held / held_until)
    if (seat.is_held) {
      if (!seat.held_until) return String(seat.held_by || "") !== sessionHolderId;
      const untilMs = new Date(seat.held_until).getTime();
      if (!Number.isNaN(untilMs) && untilMs > nowTs) {
        return String(seat.held_by || "") !== sessionHolderId;
      }
    }
    // 2. Local/cross-tab 5-minute hold
    const localHold = heldSeatsMap[String(seat.id)];
    if (localHold && localHold.expiresAt > nowTs && localHold.holderId !== sessionHolderId) {
      return true;
    }
    return false;
  };

  const activeSeatDate = formData.travelDateFrom || formData.travelDate || "";
  const seatsForSelectedDate = isRegularRoute
    ? allRouteSeats.filter((s) => !activeSeatDate || s.travel_date === activeSeatDate)
    : [];
  const availableSeatsForDate = seatsForSelectedDate.filter(
    (s) => !s.is_booked && !isSeatHeldByOther(s)
  );
  const selectedSeatObjects = seatsForSelectedDate.filter(
    (s) => !s.is_booked && !isSeatHeldByOther(s) && selectedSeatIds.includes(s.id)
  );

  // Earliest expiring hold among user's currently selected seats
  const minHoldRemainingMs = selectedSeatObjects.reduce((minMs, s) => {
    const entry = heldSeatsMap[String(s.id)];
    if (!entry || entry.holderId !== sessionHolderId) return minMs;
    const rem = entry.expiresAt - nowTs;
    return rem < minMs ? rem : minMs;
  }, Infinity);
  const effectivePassengersCount =
    isRegularRoute && selectedSeatObjects.length > 0
      ? selectedSeatObjects.length
      : passengersCount;

  const returnSeatDate = isRegularRoute && isRoundTrip ? formData.travelDateTo || "" : "";
  const returnSeatsForDate =
    isRegularRoute && isRoundTrip && returnSeatDate
      ? allRouteSeats.filter((s) => s.travel_date === returnSeatDate)
      : [];
  const availableReturnSeatsForDate = returnSeatsForDate.filter(
    (s) => !s.is_booked && !isSeatHeldByOther(s)
  );
  const returnSelectedSeatObjects = returnSeatsForDate.filter(
    (s) => !s.is_booked && !isSeatHeldByOther(s) && returnSelectedSeatIds.includes(s.id)
  );
  const effectiveReturnPassengersCount =
    isRegularRoute && isRoundTrip
      ? returnSelectedSeatObjects.length > 0
        ? returnSelectedSeatObjects.length
        : returnPassengersCount
      : 0;

  // ── Dynamic price based on currently selected route ──────────────────────────
  // Mirrors the multiplier logic in VehicleRentalDetailContent.getVehiclePrice()
  const getRoutePrice = (routeStr: string): number => {
    const rawBase = Number(vInfo?.basePrice || 0);
    const itemPrice = Number(String(item.price || 0).replace(/[^0-9.]/g, ""));
    const baseVehiclePrice = rawBase > 0 ? rawBase : itemPrice;

    if (!vInfo?.routes || vInfo.routes.length === 0 || !routeStr) {
      return itemPrice > 0 ? itemPrice : baseVehiclePrice;
    }

    const routeIdx = vInfo.routes.findIndex(
      (rt) =>
        `${rt.from} to ${rt.to}`.trim().toLowerCase() === routeStr.trim().toLowerCase() ||
        `${rt.from} ➔ ${rt.to}`.trim().toLowerCase() === routeStr.trim().toLowerCase()
    );

    if (routeIdx === -1) return itemPrice > 0 ? itemPrice : baseVehiclePrice;

    const rt = vInfo.routes[routeIdx];

    // 1. Route has its own explicit price stored in DB
    if (rt.price !== undefined && rt.price !== null && rt.price !== "") {
      const parsed = Number(String(rt.price).replace(/[^0-9.]/g, ""));
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }

    // 2. Apply proportional multiplier for route index (same as card logic)
    if (routeIdx > 0 && baseVehiclePrice > 0) {
      const multipliers = [1, 1.25, 0.9, 1.4, 1.15];
      const mult = multipliers[routeIdx % multipliers.length] || 1;
      return Math.round(baseVehiclePrice * mult);
    }

    return baseVehiclePrice;
  };

  const basePriceNum =
    isRegularRoute && selectedSeatObjects.length > 0
      ? Number(selectedSeatObjects[0].price || 0)
      : isRegularRoute && seatsForSelectedDate.length > 0
        ? Number(seatsForSelectedDate[0].price || 0)
        : getRoutePrice(selectedRoute);

  const returnBasePriceNum =
    isRegularRoute && returnSelectedSeatObjects.length > 0
      ? Number(returnSelectedSeatObjects[0].price || 0) || basePriceNum
      : isRegularRoute && returnSeatsForDate.length > 0
        ? Number(returnSeatsForDate[0].price || 0) || basePriceNum
        : basePriceNum;

  const outboundRegularNpr =
    selectedSeatObjects.length > 0
      ? selectedSeatObjects.reduce((sum, s) => sum + (Number(s.price) || basePriceNum), 0)
      : basePriceNum * passengersCount;

  const returnRegularNpr =
    isRegularRoute && isRoundTrip
      ? returnSelectedSeatObjects.length > 0
        ? returnSelectedSeatObjects.reduce((sum, s) => sum + (Number(s.price) || returnBasePriceNum), 0)
        : returnBasePriceNum * returnPassengersCount
      : 0;

  // For Vehicle Rental:
  // - One Way: flat basePriceNum (already determined per trip)
  // - Two Way / Round Trip: flat basePriceNum (already determined round trip)
  // - Private: basePriceNum * rentalDays (per day)
  // For Regular Route: price is calculated PER PERSON / PER SEAT (One Way = Travel leg, Round Trip = Travel + Return legs)
  const totalNpr = !isRegularRoute
    ? isPrivateTrip
      ? basePriceNum * Math.max(1, rentalDays)
      : basePriceNum
    : outboundRegularNpr + returnRegularNpr;

  const unitPriceFormatted = displayPrice(
    basePriceNum,
    selectedCurrency,
    nprPerOneDollar,
    nprPerOneINR
  );

  const totalPriceFormatted = displayPrice(
    totalNpr,
    selectedCurrency,
    nprPerOneDollar,
    nprPerOneINR
  );

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    if (formError) setFormError("");
    if (errorTarget) setErrorTarget("");
    if (type === "checkbox") {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const validateAndAddFiles = (files: File[]) => {
    const maxSizeBytes = 10 * 1024 * 1024; // 10MB
    const allowedExts = ["jpg", "jpeg", "png", "pdf", "docx"];
    const validFiles: File[] = [];

    for (const file of files) {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      if (!allowedExts.includes(ext)) {
        showFieldError(
          `Unsupported file type "${file.name}". Allowed: JPG, PNG, PDF, DOCX.`,
          '[data-error-target="document"]'
        );
        continue;
      }
      if (file.size > maxSizeBytes) {
        showFieldError(
          `File "${file.name}" exceeds the 10MB size limit.`,
          '[data-error-target="document"]'
        );
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length > 0) {
      setFormError("");
      setErrorTarget("");
      setUploadedFiles((prev) => [...prev, ...validFiles]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndAddFiles(Array.from(e.target.files));
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndAddFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleRemoveFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const hasFieldError = (selector: string) => Boolean(formError && errorTarget === selector);

  const renderInlineFieldError = (selector: string) => {
    if (!formError || errorTarget !== selector) return null;
    return (
      <p className="mt-1.5 text-[11px] font-semibold text-red-600 flex items-center gap-1">
        <AlertCircle size={12} className="flex-shrink-0" />
        <span>{formError}</span>
      </p>
    );
  };

  const showFieldError = (message: string, selector?: string) => {
    setFormError(message);
    setErrorTarget(selector || "");
    requestAnimationFrame(() => {
      const container = modalBodyRef.current;
      const target = selector ? container?.querySelector<HTMLElement>(selector) : null;
      const scrollTarget = target || errorBannerRef.current;
      if (scrollTarget) {
        scrollTarget.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      if (
        target &&
        (target instanceof HTMLInputElement ||
          target instanceof HTMLSelectElement ||
          target instanceof HTMLTextAreaElement)
      ) {
        target.focus({ preventScroll: true });
      }
    });
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = formData.fullName.trim();
    if (!trimmedName || trimmedName.length < 2) {
      showFieldError("Please enter your full name (at least 2 characters).", '[name="fullName"]');
      return;
    }
    if (!formData.nationality.trim()) {
      showFieldError("Please enter your nationality.", '[name="nationality"]');
      return;
    }
    const trimmedEmail = formData.email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedEmail || !emailRegex.test(trimmedEmail)) {
      showFieldError("Please enter a valid email address.", '[name="email"]');
      return;
    }
    const phoneDigits = formData.phone.replace(/\D/g, "");
    if (!formData.phone.trim() || phoneDigits.length < 7 || phoneDigits.length > 15) {
      showFieldError("Please enter a valid phone/WhatsApp number (7 to 15 digits).", '[name="phone"]');
      return;
    }

    const effectiveStartDate =
      formData.travelDateFrom || formData.travelDate;

    if (!effectiveStartDate) {
      showFieldError("Please select your travel date.", '[name="travelDateFrom"]');
      return;
    }

    const todayStr = getLocalTodayStr();
    if (effectiveStartDate < todayStr) {
      showFieldError("Travel date cannot be in the past.", '[name="travelDateFrom"]');
      return;
    }

    if (
      isRegularRoute &&
      effectiveStartDate === todayStr &&
      isTodayPastDepartureCutoff(vInfo?.startTime, 30)
    ) {
      showFieldError(
        `Booking for today closes 30 minutes before departure (${vInfo?.startTime}). Please select a future travel date.`,
        '[name="travelDateFrom"]'
      );
      return;
    }

    if (vInfo?.availableFrom && effectiveStartDate < vInfo.availableFrom) {
      showFieldError(`Selected travel date must be on or after ${vInfo.availableFrom}.`, '[name="travelDateFrom"]');
      return;
    }
    if (vInfo?.availableTo && effectiveStartDate > vInfo.availableTo) {
      showFieldError(`Selected travel date must be on or before ${vInfo.availableTo}.`, '[name="travelDateFrom"]');
      return;
    }

    if ((isRegularRoundTrip || isRentalTwoWay) && !formData.travelDateTo) {
      showFieldError(
        isRentalTwoWay
          ? "Please select your Arrival Date for a Round Trip."
          : "Please select your Return Date for a Round Trip.",
        '[name="travelDateTo"]'
      );
      return;
    }

    if (showToDate && formData.travelDateTo && formData.travelDateTo < effectiveStartDate) {
      showFieldError(
        isRegularRoute
          ? "Return date cannot be earlier than the Travel Date."
          : isRentalTwoWay
            ? "Arrival date cannot be earlier than the departure date."
            : "Return date cannot be earlier than the departure date.",
        '[name="travelDateTo"]'
      );
      return;
    }

    if (isRegularRoute && seatsForSelectedDate.length > 0) {
      if (availableSeatsForDate.length > 0 && selectedSeatObjects.length === 0 && !requestExtraSeats) {
        showFieldError(
          "Please select at least 1 available seat for Travel Date, or check 'Request additional seats' and describe your requirement in Special Notes.",
          '[data-error-target="seats"]'
        );
        return;
      }
      if (availableSeatsForDate.length === 0 && !formData.specialNotes.trim()) {
        showFieldError(
          "No seats are currently available for this Travel Date. Please leave a message in Special Notes / Description requesting the seats you need.",
          '[name="specialNotes"]'
        );
        return;
      }
    }

    if (isRegularRoute && isRoundTrip && returnSeatsForDate.length > 0) {
      if (availableReturnSeatsForDate.length > 0 && returnSelectedSeatObjects.length === 0 && !requestExtraSeats) {
        showFieldError(
          "Please select at least 1 available seat for Return Date, or check 'Request additional seats'.",
          '[data-error-target="return-seats"]'
        );
        return;
      }
      if (availableReturnSeatsForDate.length === 0 && !formData.specialNotes.trim()) {
        showFieldError(
          "No seats are currently available for the Return Date. Please leave a message in Special Notes / Description.",
          '[name="specialNotes"]'
        );
        return;
      }
    }

    if (isRegularRoute && requestExtraSeats && !formData.specialNotes.trim()) {
      showFieldError(
        "Please leave a message in Special Notes / Description specifying how many extra seats you need.",
        '[name="specialNotes"]'
      );
      return;
    }

    if (!isPrivateTrip && (!isRegularRoute || seatsForSelectedDate.length === 0) && (passengersCount < 1 || passengersCount > maxSeatsSelectable)) {
      showFieldError(
        `Please select between 1 and ${maxSeatsSelectable} passenger(s).`,
        '[data-error-target="passengers"]'
      );
      return;
    }

    if (!formData.termsAgreed) {
      showFieldError(
        "Please accept the terms and conditions to proceed.",
        '[name="termsAgreed"]'
      );
      return;
    }

    if (!selectedTravelPurposeId) {
      showFieldError("Please select a travel purpose.", '[name="travelPurposeId"]');
      return;
    }

    if (!item.id) {
      showFieldError("Vehicle information is missing.");
      return;
    }

    setFormError("");
    setErrorTarget("");
    setIsSubmitting(true);

    const now = new Date().toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });

    try {
      // Pre-submit double-booking check against live backend seat status
      if (isRegularRoute && selectedSeatObjects.length > 0 && item.id) {
        const latestRes = await getVehicleById(item.id);
        const latestVehicle = latestRes?.data?.data || latestRes?.data;
        const latestRrvList: any[] = Array.isArray(latestVehicle?.rental_route_vehicles)
          ? latestVehicle.rental_route_vehicles
          : [];
        const latestRrv =
          latestRrvList.find(
            (r) =>
              (vInfo?.rentalRouteVehicleId && Number(r.id) === Number(vInfo.rentalRouteVehicleId)) ||
              (vInfo?.routeId && Number(r.route_id) === Number(vInfo.routeId))
          ) || latestRrvList.find((r) => Array.isArray(r.seats) && r.seats.length > 0);
        const latestSeats: BackendVehicleSeat[] = Array.isArray(latestRrv?.seats)
          ? latestRrv.seats
          : [];

        if (latestSeats.length > 0) {
          setAllRouteSeats(latestSeats);
          const conflicted = selectedSeatObjects.filter((sel) => {
            const liveSeat = latestSeats.find((ls) => Number(ls.id) === Number(sel.id));
            return !liveSeat || liveSeat.is_booked || isSeatHeldByOther(liveSeat);
          });
          if (conflicted.length > 0) {
            const conflictNames = conflicted.map((c) => c.seat_name).join(", ");
            const conflictIds = conflicted.map((c) => c.id);
            releaseMySeatHolds(conflictIds);
            setSelectedSeatIds((prev) => prev.filter((id) => !conflictIds.includes(id)));
            showFieldError(
              `Seat(s) ${conflictNames} were just booked or held by another user. Please choose another available seat.`,
              '[data-error-target="seats"]'
            );
            setIsSubmitting(false);
            return;
          }
        }
      }

      const bookingData = new FormData();
      bookingData.append("booking_type", "VEHICLE");
      bookingData.append("travel_purpose_id", String(Number(selectedTravelPurposeId)));
      bookingData.append("number_of_people", String(effectivePassengersCount));
      bookingData.append("start_date", effectiveStartDate);
      const effectiveEndDate =
        formData.travelDateTo ||
        (!isRegularRoute && isPrivateTrip && rentalDays > 1
          ? addDaysToDateStr(effectiveStartDate, rentalDays)
          : effectiveStartDate);
      if (effectiveEndDate) {
        bookingData.append("end_date", effectiveEndDate);
        if (isRegularRoundTrip) {
          bookingData.append("return_date", effectiveEndDate);
        }
      }
      bookingData.append("frontend_total_amount", String(totalNpr));

      if (vInfo?.rentalRouteVehicleId) {
        bookingData.append("rental_route_vehicle_id", String(vInfo.rentalRouteVehicleId));
      }

      const serviceLabel = isRegularRoute ? "Regular Route Vehicle" : "Vehicle Rental";
      const scheduleTag =
        isRegularRoute && (vInfo?.startTime || vInfo?.endTime)
          ? ` [Schedule: ${vInfo?.startTime || ""}${vInfo?.endTime ? ` - ${vInfo.endTime}` : ""}]`
          : "";
      const seatsTag =
        isRegularRoute && selectedSeatObjects.length > 0
          ? ` [Travel Seats: ${selectedSeatObjects.map((s) => s.seat_name).join(", ")}]`
          : "";
      const returnSeatsTag =
        isRegularRoute && isRoundTrip && returnSelectedSeatObjects.length > 0
          ? ` [Return Seats: ${returnSelectedSeatObjects.map((s) => s.seat_name).join(", ")}]`
          : "";
      const returnPaxTag =
        isRegularRoute && isRoundTrip
          ? ` [Travel Pax: ${effectivePassengersCount}] [Return Pax: ${effectiveReturnPassengersCount}]`
          : "";
      const extraSeatTag =
        isRegularRoute && (requestExtraSeats || availableSeatsForDate.length === 0)
          ? " [Extra Seat Request]"
          : "";
      const rentalDaysTag =
        !isRegularRoute && isPrivateTrip ? ` [Rental Days: ${Math.max(1, rentalDays)}]` : "";
      const notesBase = `[Service: ${serviceLabel}] [Route: ${selectedRoute || "Standard Route"}] [Trip Type: ${tripType}]${scheduleTag}${seatsTag}${returnSeatsTag}${returnPaxTag}${extraSeatTag}${rentalDaysTag}`;
      const finalNotes = formData.specialNotes.trim()
        ? `${notesBase} ${formData.specialNotes.trim()}`
        : notesBase;

      // Match CMS FormData structure for both Vehicle Rental & Regular Route (applicant[...] + purpose)
      bookingData.append("purpose", finalNotes);
      bookingData.append("applicant[full_name]", trimmedName);
      bookingData.append("applicant[email]", trimmedEmail);
      bookingData.append(
        "applicant[phone_whatsapp]",
        `${formData.phoneCode} ${formData.phone.trim()}`
      );
      bookingData.append("applicant[nationality]", formData.nationality.trim());
      if (formData.pickupAddress.trim()) {
        bookingData.append("applicant[pickup_hotel]", formData.pickupAddress.trim());
      }
      if (formData.specialNotes.trim()) {
        bookingData.append("applicant[dietary_health_notes]", formData.specialNotes.trim());
      }
      if (!isRegularRoute && uploadedFiles.length > 0) {
        bookingData.append("applicant[document]", uploadedFiles[0]);
      }

      if (isRegularRoute) {
        if (isRegularRoundTrip) {
          bookingData.append("return_number_of_people", String(effectiveReturnPassengersCount));
        }
        if (selectedSeatObjects.length > 0) {
          bookingData.append("route_vehicle_seat_id", String(selectedSeatObjects[0].id));
        }
        if (selectedSeatObjects.length > 0 || returnSelectedSeatObjects.length > 0) {
          const allBookedSeats = [...selectedSeatObjects, ...returnSelectedSeatObjects];
          allBookedSeats.forEach((seat, idx) => {
            bookingData.append(`seat_ids[${idx}]`, String(seat.id));
            bookingData.append(`seat_names[${idx}]`, seat.seat_name);
          });
        }
      }

      const response = await createBooking(bookingData);

      const booking = response?.data?.data || response?.data;

      if (!booking?.id) {
        throw new Error("Booking ID was not returned by the backend.");
      }

      // IMPORTANT: mark booking created synchronously before releasing holds so BroadcastChannel/timer won't fire expiry
      bookingCreatedRef.current = true;
      setFormError("");
      setErrorTarget("");

      // IMPORTANT: save real booking ID for payment initiation
      setBookingId(Number(booking.id));

      // Use backend booking reference
      setSubmissionId(booking.booking_reference || "");

      setSubmittedAt(now);

      // Release local holds once booking is created on backend
      releaseMySeatHolds();

      // Only go to payment after booking was successfully created
      setCurrentStep("payment");

    } catch (err: any) {
      console.error("Vehicle booking failed:", err);
      // Refresh live seats in case a concurrent booking just completed
      if (isRegularRoute && item?.id) {
        getVehicleById(item.id)
          .then((res) => {
            const vDetail = res?.data?.data || res?.data;
            const rrvList: any[] = Array.isArray(vDetail?.rental_route_vehicles)
              ? vDetail.rental_route_vehicles
              : [];
            const matched =
              rrvList.find(
                (r) =>
                  (vInfo?.rentalRouteVehicleId && Number(r.id) === Number(vInfo.rentalRouteVehicleId)) ||
                  (vInfo?.routeId && Number(r.route_id) === Number(vInfo.routeId))
              ) || rrvList.find((r) => Array.isArray(r.seats) && r.seats.length > 0);
            if (Array.isArray(matched?.seats)) {
              setAllRouteSeats(matched.seats);
            }
          })
          .catch(() => { });
      }

      const backendErrors = err?.response?.data?.errors as Record<string, string[]> | undefined;
      const firstErrorKey = backendErrors ? Object.keys(backendErrors)[0] : undefined;
      const firstBackendFieldMsg = firstErrorKey ? backendErrors?.[firstErrorKey]?.[0] : undefined;
      const resolvedMessage =
        firstBackendFieldMsg ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to create booking. Please try again.";
      const errorSelectorMap: Record<string, string> = {
        customer_name: '[name="fullName"]',
        "applicant.full_name": '[name="fullName"]',
        nationality: '[name="nationality"]',
        "applicant.nationality": '[name="nationality"]',
        customer_email: '[name="email"]',
        "applicant.email": '[name="email"]',
        customer_phone: '[name="phone"]',
        "applicant.phone_whatsapp": '[name="phone"]',
        start_date: '[name="travelDateFrom"]',
        end_date: '[name="travelDateTo"]',
        return_date: '[name="travelDateTo"]',
        number_of_people: '[data-error-target="passengers"]',
        pickup_address: '[name="pickupAddress"]',
        "applicant.pickup_hotel": '[name="pickupAddress"]',
        travel_purpose_id: '[name="travelPurposeId"]',
        special_requests: '[name="specialNotes"]',
        purpose: '[name="specialNotes"]',
        "applicant.dietary_health_notes": '[name="specialNotes"]',
        document: '[data-error-target="document"]',
        "applicant.document": '[data-error-target="document"]',
      };
      const inferSelectorFromMessage = (msg: string): string | undefined => {
        const lower = msg.toLowerCase();
        if (lower.includes("end date") || lower.includes("arrival date") || lower.includes("return date")) {
          return '[name="travelDateTo"]';
        }
        if (lower.includes("start date") || lower.includes("departure date") || lower.includes("travel date")) {
          return '[name="travelDateFrom"]';
        }
        if (lower.includes("email")) return '[name="email"]';
        if (lower.includes("phone") || lower.includes("whatsapp")) return '[name="phone"]';
        if (lower.includes("name")) return '[name="fullName"]';
        if (lower.includes("nationality")) return '[name="nationality"]';
        if (lower.includes("travel purpose") || lower.includes("purpose")) return '[name="travelPurposeId"]';
        if (lower.includes("passenger") || lower.includes("people") || lower.includes("capacity")) {
          return '[data-error-target="passengers"]';
        }
        if (lower.includes("seat")) return '[data-error-target="seats"]';
        if (lower.includes("document") || lower.includes("file")) return '[data-error-target="document"]';
        return undefined;
      };
      const resolvedSelector =
        (firstErrorKey ? errorSelectorMap[firstErrorKey] : undefined) ||
        inferSelectorFromMessage(resolvedMessage);
      showFieldError(resolvedMessage, resolvedSelector);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEsewaPayment = async () => {
    if (!bookingId) {
      setFormError("Booking ID is missing. Please create the booking first.");
      return;
    }

    try {
      setIsProcessingPayment(true);
      setFormError("");
      setSelectedPaymentMethod("esewa");

      const response = await initiatePayment({
        booking_id: bookingId,
        provider: "ESEWA",
      });

      const data = response?.data?.data;

      if (!data?.payment_url) {
        throw new Error("eSewa payment URL was not returned.");
      }

      const form = document.createElement("form");
      form.method = "POST";
      form.action = data.payment_url;

      const fields = {
        amount: data.amount,
        tax_amount: data.tax_amount,
        total_amount: data.total_amount,
        transaction_uuid: data.transaction_uuid,
        product_code: data.product_code,
        product_service_charge: data.product_service_charge,
        product_delivery_charge: data.product_delivery_charge,
        success_url: data.success_url,
        failure_url: data.failure_url,
        signed_field_names: data.signed_field_names,
        signature: data.signature,
      };

      Object.entries(fields).forEach(([key, value]) => {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = key;
        input.value = String(value ?? "");
        form.appendChild(input);
      });

      document.body.appendChild(form);
      form.submit();
    } catch (err: any) {
      console.error("eSewa payment initiation failed:", err);

      setFormError(
        err?.response?.data?.message ||
        err?.message ||
        "Failed to initiate eSewa payment."
      );

      setIsProcessingPayment(false);
    }
  };

  const handlePayLater = async () => {
    if (!bookingId) {
      setFormError("Booking ID is missing. Please create the booking first.");
      return;
    }

    try {
      setIsProcessingPayment(true);
      setFormError("");
      setSelectedPaymentMethod("pay_later");

      const response = await initiatePayment({
        booking_id: bookingId,
        provider: "PAYLATER",
      });

      if (!response?.data?.status) {
        throw new Error(
          response?.data?.message || "Failed to select Pay Later."
        );
      }

      setPaymentStatus("unpaid");
      setCurrentStep("submitted");
    } catch (err: any) {
      console.error("Pay Later failed:", err);

      setFormError(
        err?.response?.data?.message ||
        err?.message ||
        "Failed to select Pay Later."
      );
    } finally {
      setIsProcessingPayment(false);
    }
  };
  const handleCopyId = () => {
    navigator.clipboard.writeText(submissionId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsAppShare = () => {
    const route = selectedRoute || (vInfo?.fromLocation && vInfo?.destination
      ? `${vInfo.fromLocation} to ${vInfo.destination}`
      : item.location || "Nepal Route");

    const msg = encodeURIComponent(
      `*Official Vehicle Rental Booking Confirmation*\n\n` +
      `📌 *Booking Reference:* ${submissionId}\n` +
      `🚗 *Vehicle:* ${item.title}\n` +
      `🛣️ *Route:* ${route}\n` +
      `🏷️ *Trip Type:* ${tripType}\n` +
      `👥 *Passengers:* ${passengersCount} Pax\n` +
      `📅 *Travel Date:* ${formData.travelDateFrom || formData.travelDate}${formData.travelDateTo ? ` to ${formData.travelDateTo}` : ""}\n` +
      `📍 *Pickup Location:* ${formData.pickupAddress || "To be confirmed"}\n` +
      `👤 *Lead Passenger:* ${formData.fullName}\n` +
      `📞 *Contact:* ${formData.phoneCode} ${formData.phone}\n` +
      `💰 *Total Rental Fee:* ${totalPriceFormatted}\n` +
      `💳 *Payment Method:* ${selectedPaymentMethod === "esewa" ? "eSewa Digital Wallet" : "Pay Later"}\n` +
      `📊 *Payment Status:* ${paymentStatus.toUpperCase()}\n` +
      `🔍 *Payment Verification:* PENDING\n\n` +
      `Hello Trip Himalaya (Vehicle & Fleet Operations), I have booked a vehicle rental online. Please confirm booking receipt and driver assignment.`
    );
    window.open(
      `https://api.whatsapp.com/send?phone=9779851403761&text=${msg}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handlePrintSlip = () => {
    const route = selectedRoute || (vInfo?.fromLocation && vInfo?.destination
      ? `${vInfo.fromLocation} to ${vInfo.destination}`
      : item.location || "Nepal Route");

    const travelDateRange = formData.travelDateFrom || formData.travelDate
      ? `${formData.travelDateFrom || formData.travelDate}${formData.travelDateTo ? ` to ${formData.travelDateTo}` : ""}`
      : "Flexible";

    const printContent = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <title>Vehicle_Rental_Slip_${submissionId}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
          @page {
            size: A4 portrait;
            margin: 0;
          }
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
            background: #fff;
            color: #0f172a;
            font-size: 11px;
            line-height: 1.45;
          }
          .page {
            width: 210mm;
            min-height: 297mm;
            padding: 12mm 12mm 10mm 12mm;
            display: flex;
            flex-direction: column;
            gap: 0;
            position: relative;
          }

          /* ── WATERMARK ── */
          .watermark-wrapper {
            position: fixed;
            top: 0; left: 0; right: 0; bottom: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            pointer-events: none;
            user-select: none;
            z-index: 999;
          }
          .watermark {
            transform: rotate(-28deg);
            font-size: 42px;
            font-weight: 900;
            color: rgba(0, 0, 0, 0.04);
            text-transform: uppercase;
            letter-spacing: 0.05em;
            line-height: 2.2;
            white-space: nowrap;
            text-align: center;
          }

          /* ── LETTERHEAD ── */
          .letterhead {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-bottom: 8px;
            border-bottom: 2.5px solid #000;
            margin-bottom: 10px;
          }
          .lh-left {
            display: flex;
            align-items: center;
            gap: 12px;
          }
          .logo-img {
            height: 70px;
            width: auto;
            object-fit: contain;
            flex-shrink: 0;
          }
          .company-name-block {
            display: flex;
            flex-direction: column;
            justify-content: center;
          }
          .company-name-main {
            font-size: 15px;
            font-weight: 900;
            line-height: 1.1;
            color: #000;
          }
          .company-tagline {
            font-size: 9px;
            color: #000;
            font-weight: 600;
            margin-top: 2px;
          }
          .company-contact-row {
            font-size: 8.5px;
            color: #222;
            margin-top: 2px;
            font-weight: 500;
          }
          .lh-right {
            text-align: right;
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            gap: 3px;
          }
          .official-badge {
            display: inline-block;
            border: 1.5px solid #000;
            color: #000;
            font-size: 8.5px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            padding: 2px 8px;
            border-radius: 3px;
          }
          .slip-date {
            font-size: 8.5px;
            color: #444;
            font-weight: 600;
          }

          /* ── TITLE BAND ── */
          .title-band {
            background: #000;
            color: #fff;
            padding: 8px 12px;
            border-radius: 5px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 10px;
          }
          .title-band h1 {
            font-size: 13px;
            font-weight: 900;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: #fff;
          }
          .title-band .destination {
            font-size: 10px;
            color: #ffb3d9;
            font-weight: 700;
            margin-top: 1px;
          }
          .doc-id { text-align: right; }
          .doc-id-label { font-size: 8px; color: #aaa; text-transform: uppercase; letter-spacing: 0.8px; }
          .doc-id-val { font-family: monospace; font-weight: 900; font-size: 13px; color: #fff; }

          /* ── SECTION HEADING ── */
          .section-heading {
            display: flex;
            align-items: center;
            gap: 6px;
            margin: 10px 0 6px 0;
          }
          .sh-text {
            font-size: 9.5px;
            font-weight: 900;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            color: #000;
            white-space: nowrap;
          }
          .sh-line {
            flex: 1;
            height: 1px;
            background: #000;
          }

          /* ── DETAIL TABLE ── */
          .detail-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 9.5px;
          }
          .detail-table th, .detail-table td {
            border: 1px solid #cbd5e1;
            padding: 4.5px 7px;
            vertical-align: top;
          }
          .td-label {
            background: #f8fafc;
            font-weight: 700;
            color: #334155;
            width: 22%;
          }
          .td-value {
            color: #0f172a;
            font-weight: 500;
            width: 28%;
          }
          .td-value.accent { font-weight: 700; color: #000; }
          .td-value.mono { font-family: monospace; font-weight: 700; }
          .td-value.fee { font-size: 11px; font-weight: 900; color: #be185d; }

          /* ── NOTICE BOX ── */
          .notice-box {
            background: #fdf4ff;
            border: 1px solid #f0abfc;
            border-left: 4px solid #a855f7;
            padding: 7px 10px;
            border-radius: 4px;
            font-size: 9.5px;
            color: #581c87;
            margin-top: 8px;
            line-height: 1.4;
          }

          /* ── CHECKLIST ── */
          .checklist-box {
            background: #f0fdf4;
            border: 1px solid #86efac;
            padding: 7px 10px;
            border-radius: 4px;
            margin-top: 8px;
            font-size: 9px;
            color: #14532d;
          }
          .checklist-title {
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            font-size: 9px;
            margin-bottom: 4px;
            color: #166534;
          }
          .checklist-items {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 3px 12px;
          }

          /* ── FOOTER ── */
          .doc-footer {
            margin-top: auto;
            padding-top: 8px;
            border-top: 1.5px solid #000000;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 8px;
            color: #444;
          }
        </style>
      </head>
      <body>
        <div class="page">
          <!-- WATERMARK -->
          <div class="watermark-wrapper">
            <div class="watermark">Trip Himalaya Tours and Travels</div>
          </div>

          <!-- LETTERHEAD -->
          <div class="letterhead">
            <div class="lh-left">
              <img src="${THTTLogo}" class="logo-img" alt="Trip Himalaya Tours and Travels" />
              <div class="company-name-block">
                <div class="company-name-main">Trip Himalaya Tours &amp; Travels Pvt. Ltd.</div>
                <div class="company-tagline">Govt. Registered Highway Chauffeur &amp; Tourist Transport Service</div>
                <div class="company-contact-row">Airport, Shambhu Marg, Road No. 04, Kathmandu, Nepal &nbsp;|&nbsp; +977 9851403761 &nbsp;|&nbsp; dev.triphimalayatt@gmail.com</div>
              </div>
            </div>
            <div class="lh-right">
              <div class="official-badge">Official Document</div>
              <div class="slip-date">Issued: ${submittedAt}</div>
            </div>
          </div>

          <!-- DOC TITLE BAND -->
          <div class="title-band">
            <div>
              <h1>Vehicle Rental Booking Slip</h1>
              <div class="destination">Vehicle: ${item.title} &nbsp;/&nbsp; Route: ${route}</div>
            </div>
            <div class="doc-id">
              <div class="doc-id-label">Booking Reference</div>
              <div class="doc-id-val">${submissionId}</div>
            </div>
          </div>

          <!-- PASSENGER DETAILS SECTION -->
          <div class="section-heading">
            <div class="sh-text">Primary Passenger &amp; Contact Details</div>
            <div class="sh-line"></div>
          </div>
          <table class="detail-table">
            <tr>
              <td class="td-label">Full Name</td>
              <td class="td-value accent">${formData.fullName || "—"}</td>
              <td class="td-label">Contact / WhatsApp</td>
              <td class="td-value">${formData.phone ? `${formData.phoneCode} ${formData.phone}` : "—"}</td>
            </tr>
            <tr>
              <td class="td-label">Email Address</td>
              <td class="td-value">${formData.email || "—"}</td>
              <td class="td-label">Nationality</td>
              <td class="td-value">${formData.nationality || "—"}</td>
            </tr>
            <tr>
              <td class="td-label">Pickup Location</td>
              <td class="td-value accent" colspan="3">${formData.pickupAddress || "To be confirmed with fleet coordinator"}</td>
            </tr>
            ${formData.specialNotes ? `
            <tr>
              <td class="td-label">Special Notes</td>
              <td class="td-value" colspan="3">${formData.specialNotes}</td>
            </tr>
            ` : ""}
          </table>

          <!-- VEHICLE & TRIP DETAILS -->
          <div class="section-heading">
            <div class="sh-text">Vehicle &amp; Journey Details</div>
            <div class="sh-line"></div>
          </div>
          <table class="detail-table">
            <tr>
              <td class="td-label">Reserved Vehicle</td>
              <td class="td-value accent">${item.title}</td>
              <td class="td-label">Vehicle Type</td>
              <td class="td-value">${vInfo?.vehicleType || "Chauffeur Transport"}</td>
            </tr>
            <tr>
              <td class="td-label">Trip Route</td>
              <td class="td-value">${route}</td>
              <td class="td-label">Trip Type</td>
              <td class="td-value accent">${tripType}</td>
            </tr>
            <tr>
              <td class="td-label">Travel Date</td>
              <td class="td-value mono accent">${travelDateRange}</td>
              <td class="td-label">Rental Duration</td>
              <td class="td-value">${item.duration || "As per scheduled trip"}</td>
            </tr>
            <tr>
              <td class="td-label">Fuel &amp; Chauffeur</td>
              <td class="td-value">${vInfo?.fuelType || "Standard"} • Included Driver</td>
              <td class="td-label">Passenger Count</td>
              <td class="td-value">${passengersCount} ${passengersCount === 1 ? "Passenger" : "Passengers"}</td>
            </tr>
          </table>

          <!-- PAYMENT INFORMATION -->
          <div class="section-heading">
            <div class="sh-text">Payment Information</div>
            <div class="sh-line"></div>
          </div>
          <table class="detail-table">
            <tr>
              <td class="td-label">Payment Method</td>
              <td class="td-value" style="font-weight:700;">${selectedPaymentMethod === "esewa"
        ? "eSewa Digital Wallet"
        : "Pay Later (Deferred / Pay at Office)"
      }</td>
              <td class="td-label">Total Rental Fee</td>
              <td class="td-value fee">${totalPriceFormatted}</td>
            </tr>
            <tr>
              <td class="td-label">Amount Paid</td>
              <td class="td-value fee" style="color:${paymentStatus === "paid" ? "#047857" : "#b45309"
      };">${paymentStatus === "paid"
        ? totalPriceFormatted
        : selectedCurrency
          ? `${selectedCurrency} 0 (Pay Later)`
          : "NPR 0 (Pay Later)"
      }</td>
              <td class="td-label">Payment Status</td>
              <td class="td-value" style="font-weight:900; font-size:10px; color:${paymentStatus === "paid" ? "#047857" : "#b45309"
      };">${paymentStatus.toUpperCase()}</td>
            </tr>
            <tr>
              <td class="td-label">Payment Verification</td>
              <td class="td-value" colspan="3" style="font-weight:900; font-size:10px; color:#1d4ed8;">PENDING</td>
            </tr>
          </table>

          <!-- NOTICE -->
          <div class="notice-box">
            <strong>Next Step:</strong> Our fleet coordinator will contact you within <strong>15–30 minutes</strong> via WhatsApp or phone call to verify pickup time, coordinate luggage allowances, and share your dedicated driver contact.
          </div>

          <!-- CHECKLIST -->
          <div class="checklist-box">
            <div class="checklist-title">Passenger Checklist for Journey Day:</div>
            <div class="checklist-items">
              <div>✓ Valid Government Photo ID or Passport</div>
              <div>✓ Booking Confirmation Reference (${submissionId})</div>
              <div>✓ Exact Hotel / Landmark Pickup Address</div>
              <div>✓ Keep WhatsApp Active for Driver Live Location</div>
            </div>
          </div>

          <!-- FOOTER -->
          <div class="doc-footer">
            <span>Official Transport Acknowledgement &nbsp;|&nbsp; Trip Himalaya Tours &amp; Travels Pvt. Ltd.</span>
            <span>System Generated &nbsp;•&nbsp; Ref: ${submissionId}</span>
          </div>
        </div>
      </body>
      </html>
    `;

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(printContent);
      doc.close();
      iframe.contentWindow?.focus();
      setTimeout(() => {
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 1200);
      }, 350);
    } else {
      window.print();
    }
  };

  const handleResetAndClose = () => {
    setCurrentStep("form");
    setSubmissionId("");
    setPaymentStatus("unpaid");
    setSelectedPaymentMethod("esewa");
    setIsProcessingPayment(false);
    setBookingId(null);
    onClose();
  };

  return (
    <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-gray-100 overflow-hidden my-3 sm:my-6 flex flex-col max-h-[92vh]">

        {/* ── MODAL HEADER (Previous design as requested) ── */}
        {currentStep === "submitted" ? (
          <div className="p-4 sm:p-5 bg-gradient-to-r from-[#200B3B] via-[#3B145C] to-[#200B3B] text-white flex items-center justify-between border-b border-white/10 flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center flex-shrink-0 shadow-inner">
                <MapPin size={20} className="text-pink-300" />
              </div>
              <div>
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-[#FF4FA3] block">
                  SUBMISSION CONFIRMED
                </span>
                <h3 className="text-sm sm:text-base font-black tracking-tight leading-tight text-white">
                  {item.title}
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetAndClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-all cursor-pointer hover:rotate-90"
            >
              <X size={16} />
            </button>
          </div>
        ) : currentStep === "payment" ? (
          <div className="relative bg-gradient-to-r from-[#200B3B] via-[#2D1347] to-[#3B145C] text-white p-5 sm:p-6 flex-shrink-0">
            <button
              type="button"
              onClick={handleResetAndClose}
              aria-label="Close dialog"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
            >
              <X size={18} />
            </button>
            <h3 className="text-xl sm:text-2xl font-black text-white leading-tight pr-8">
              Payment Method
            </h3>
            <p className="text-xs text-gray-200 mt-1">
              {item.title}
            </p>
          </div>
        ) : (
          /* Previous original header design */
          <div className="relative bg-gradient-to-r from-[#200B3B] via-[#2D1347] to-[#3B145C] text-white p-5 sm:p-6">
            <button
              type="button"
              onClick={handleResetAndClose}
              aria-label="Close dialog"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
            >
              <X size={18} />
            </button>

            <h3 className="text-xl sm:text-2xl font-black text-white leading-tight pr-8">
              Book: {item.title}
            </h3>

            <div className="flex flex-wrap items-center gap-2.5 mt-3 text-xs text-gray-200">
              <span className="bg-white/10 px-3 py-1 rounded-full font-bold backdrop-blur-xs text-pink-300">
                {item.category || "Vehicle Rental"}
              </span>
              {tripType && (
                <span className="bg-white/15 px-3 py-1 rounded-full font-bold backdrop-blur-xs text-yellow-300 border border-white/10">
                  Trip Type: {tripType}
                </span>
              )}
              {item.duration && (
                <span className="flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full backdrop-blur-xs font-medium">
                  <Clock size={13} className="text-pink-400" />
                  {item.duration}
                </span>
              )}
              {item.location && (
                <span className="flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full backdrop-blur-xs font-medium">
                  <MapPin size={13} className="text-pink-400" />
                  {item.location}
                </span>
              )}
              {isPrivateTrip ? (
                <span className="flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full backdrop-blur-xs font-medium text-purple-200">
                  <Users size={12} className="text-purple-300" />
                  {totalSeats} seats (Whole Vehicle)
                </span>
              ) : (
                <span className="flex items-center gap-1 bg-emerald-500/20 border border-emerald-400/30 px-3 py-1 rounded-full backdrop-blur-xs font-bold text-emerald-300">
                  <Users size={12} />
                  {isRegularRoute && seatsForSelectedDate.length > 0
                    ? `${availableSeatsForDate.length} / ${seatsForSelectedDate.length} seats`
                    : `${availableSeats} / ${totalSeats} seats`}
                </span>
              )}
              <span className="bg-[#E11D48] text-white font-extrabold px-3 py-1 rounded-full shadow-sm ml-auto flex items-baseline gap-1">
                {unitPriceFormatted}
                <span className="text-[10px] font-semibold text-red-200">
                  {isRegularRoute
                    ? "/ person"
                    : isPrivateTrip
                      ? "/ per day"
                      : isRentalTwoWay
                        ? "/ round trip"
                        : "/ per trip"}
                </span>
              </span>
            </div>
          </div>
        )}

        {/* ── MODAL BODY SCROLLABLE ── */}
        <div ref={modalBodyRef} className="p-4 sm:p-5 overflow-y-auto">
          {currentStep === "payment" ? (
            /* =======================================================================
               PAYMENT METHOD VIEW (eSewa & Pay Later)
               ======================================================================= */
            <div className="space-y-3">
              {formError && (
                <div ref={errorBannerRef} className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2">
                  <AlertCircle size={15} className="flex-shrink-0 text-red-500 mt-0.5" />
                  <span className="leading-snug">{formError}</span>
                </div>
              )}
              <PaymentMethod
                bookingReference={submissionId}
                packageTitle={item.title}
                category="Vehicle Rental"
                tierName={tripType}
                guestsCount={passengersCount}
                unitPriceFormatted={unitPriceFormatted}
                totalPriceFormatted={totalPriceFormatted}
                travelDate={formData.travelDateFrom ? `Date: ${formData.travelDateFrom}` : undefined}
                isProcessingPayment={isProcessingPayment}
                initialMethod={selectedPaymentMethod}
                onMethodChange={setSelectedPaymentMethod}
                onPayWithEsewa={handleEsewaPayment}
                onPayLater={handlePayLater}
              />
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setCurrentStep("form")}
                  className="text-xs text-slate-500 hover:text-slate-800 font-medium underline transition-colors cursor-pointer"
                >
                  ← Edit Booking Details
                </button>
              </div>
            </div>
          ) : currentStep === "submitted" ? (
            /* =======================================================================
               CONFIRMATION & VOUCHER VIEW
               ======================================================================= */
            <div className="space-y-3 text-center animate-in fade-in zoom-in-95 duration-200">

              {/* Top Greeting & Status */}
              <div className="space-y-1.5 pt-0.5">
                <div className={`inline-flex items-center justify-center w-12 h-12 rounded-2xl text-white mb-0.5 shadow-md ring-4 ${paymentStatus === "paid"
                  ? "bg-gradient-to-tr from-emerald-500 to-teal-400 shadow-emerald-500/20 ring-emerald-50"
                  : "bg-gradient-to-tr from-amber-500 to-orange-400 shadow-amber-500/20 ring-amber-50"
                  }`}>
                  <CheckCircle2 size={26} className="stroke-[2.5]" />
                </div>
                <div>
                  <span className={`px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${paymentStatus === "paid"
                    ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                    : "bg-amber-100 text-amber-800 border border-amber-200"
                    }`}>
                    {paymentStatus === "paid" ? "Payment Received • Booking Registered" : "Booking Registered • Payment Pending"}
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5">
                  <h4 className="text-base sm:text-lg font-black text-[#1A0B2E] tracking-tight">
                    Thank you, {formData.fullName || "Valued Passenger"}!
                  </h4>
                  <BadgeCheck size={18} className="text-emerald-600 flex-shrink-0" />
                </div>
                <p className="text-xs text-slate-500">
                  Your reservation for{" "}
                  <strong className="text-slate-800 font-semibold">{item.title}</strong> has been registered.
                </p>
              </div>

              {/* Officer Contact Notice Card */}
              <div className="bg-gradient-to-r from-purple-50/70 via-white to-purple-50/50 border border-purple-100 rounded-xl px-3.5 py-2.5 text-left shadow-2xs">
                <span className="text-xs font-black text-[#1A0B2E] block mb-0.5">
                  Driver Assignment &amp; Live Tracking
                </span>
                <p className="text-[11px] text-slate-600 leading-snug">
                  Our fleet coordinator will contact you on{" "}
                  <strong className="text-slate-800">WhatsApp &amp; Phone</strong> (
                  {formData.phone ? `${formData.phoneCode} ${formData.phone}` : "your number"}
                  ) before travel to coordinate coordinates.
                </p>
              </div>

              {/* Digital E-Receipt Voucher Card */}
              <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs text-left">
                {/* Submission Reference ID Header */}
                <div className="bg-[#FAF8FD] px-3.5 py-2.5 border-b border-purple-100/70 flex items-center justify-between">
                  <div>
                    <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-500 block leading-none">
                      OFFICIAL SUBMISSION NUMBER
                    </span>
                    <span className="font-mono font-black text-sm sm:text-base text-[#1A0B2E] tracking-wider mt-0.5 block">
                      {submissionId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyId}
                    className="flex items-center gap-1 text-[11px] font-bold text-purple-700 bg-purple-100/70 hover:bg-purple-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>

                {/* Key Details Grid */}
                <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs bg-white">
                  <div className="bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Lead Passenger</span>
                    <span className="font-bold text-[#1A0B2E] truncate block text-xs mt-0.5">
                      {formData.fullName || "—"}
                    </span>
                  </div>

                  <div className="bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Passengers</span>
                    <span className="font-bold text-[#1A0B2E] truncate block text-xs mt-0.5">
                      {passengersCount} {passengersCount > 1 ? "Passengers" : "Passenger"}
                    </span>
                  </div>

                  <div className="bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Trip Type</span>
                    <span className="font-bold text-[#E91E63] truncate block text-xs mt-0.5">
                      {tripType}
                    </span>
                  </div>

                  <div className="bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Total Rental Fee</span>
                    <span className="font-black text-[#1A0B2E] text-xs mt-0.5 block">
                      {totalPriceFormatted}
                    </span>
                  </div>

                  <div className="bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Travel Date</span>
                    <span className="font-medium text-slate-700 text-xs truncate block mt-0.5">
                      {formData.travelDateFrom || formData.travelDate || "Flexible"}
                    </span>
                  </div>

                  <div className="bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Submitted At</span>
                    <span className="font-medium text-slate-700 text-[10.5px] truncate block mt-0.5">
                      {submittedAt}
                    </span>
                  </div>

                  <div className="bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Payment Status</span>
                    <span className={`font-black text-xs mt-0.5 block ${paymentStatus === "paid" ? "text-emerald-700" : "text-amber-600"}`}>
                      {paymentStatus.toUpperCase()} ({selectedPaymentMethod === "esewa" ? (paymentStatus === "paid" ? "eSewa" : "eSewa Pending") : "Pay Later"})
                    </span>
                  </div>

                  <div className="bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Payment Verification</span>
                    <span className="font-black text-blue-600 text-xs mt-0.5 block">
                      PENDING
                    </span>
                  </div>

                  <div className="bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Pickup Location</span>
                    <span className="font-semibold text-slate-700 text-xs truncate block mt-0.5">
                      {formData.pickupAddress || "To be shared"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="flex-1 py-2.5 px-3 bg-[#25D366] hover:bg-[#20bd5a] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-500/20 active:scale-98 transition-all cursor-pointer"
                >
                  <MessageCircle size={15} />
                  <span>Chat on WhatsApp</span>
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handlePrintSlip}
                    className="flex-1 py-2.5 px-3.5 bg-white hover:bg-purple-50/70 border border-purple-200 text-[#1A0B2E] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-2xs transition-all cursor-pointer hover:border-purple-300"
                  >
                    <Printer size={13} className="text-purple-700" />
                    <span>Print Slip</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    className="flex-1 py-2.5 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* =======================================================================
               VEHICLE RENTAL BOOKING FORM — EXACT PREVIOUS INPUT ARRANGEMENT
               ======================================================================= */
            <form noValidate onSubmit={handleSubmitForm} className="space-y-4">
              {formError && (
                <div ref={errorBannerRef} className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2">
                  <AlertCircle size={15} className="flex-shrink-0 text-red-500 mt-0.5" />
                  <span className="leading-snug">{formError}</span>
                </div>
              )}

              {/* Selected Route Display & Switcher Banner */}
              {selectedRoute && (
                <div className="p-3 bg-purple-50/80 border border-purple-200/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#200B3B] text-[#FF4FA3] flex items-center justify-center flex-shrink-0 shadow-xs">
                      <MapPin size={15} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-black text-purple-700 uppercase tracking-wider block">
                        {isRegularRoute ? "Regular Route Schedule" : "Booking Route"}
                      </span>
                      <span className="text-xs sm:text-sm font-extrabold text-[#200B3B] truncate block">
                        {selectedRoute}
                      </span>
                      {isRegularRoute && (vInfo?.startTime || vInfo?.endTime || vInfo?.totalCapacity) && (
                        <span className="text-[10px] font-semibold text-gray-600 block mt-0.5">
                          {vInfo?.startTime && vInfo?.endTime
                            ? `Time: ${vInfo.startTime} → ${vInfo.endTime}`
                            : vInfo?.startTime
                              ? `Departure: ${vInfo.startTime}`
                              : ""}
                          {(vInfo?.startTime || vInfo?.endTime) && vInfo?.totalCapacity ? " · " : ""}
                          {vInfo?.totalCapacity ? `Total Capacity: ${vInfo.totalCapacity} Seats` : ""}
                        </span>
                      )}
                    </div>
                  </div>

                  {vInfo?.routes && vInfo.routes.length > 1 && (
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span className="text-[10px] text-gray-500 font-bold uppercase">Change:</span>
                      <select
                        value={selectedRoute}
                        onChange={(e) => setSelectedRoute(e.target.value)}
                        className="bg-white border border-purple-200 rounded-xl px-2.5 py-1 text-xs font-bold text-[#200B3B] focus:outline-none focus:ring-2 focus:ring-purple-200 cursor-pointer shadow-2xs"
                      >
                        {vInfo.routes.map((rt, idx) => {
                          const routeName = `${rt.from} to ${rt.to}`;
                          return (
                            <option key={idx} value={routeName}>
                              {rt.from} ➔ {rt.to}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* 1. Primary Traveller Name */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Primary Traveller Name <span className="text-[#E11D48]">*</span>
                </label>
                <div className="relative">
                  <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    name="fullName"
                    required
                    placeholder="e.g. Ram Sharma"
                    value={formData.fullName}
                    onChange={handleChange}
                    className={`w-full h-10 pl-9 pr-3 bg-gray-50 border rounded-xl text-xs text-gray-800 placeholder:text-[11px] placeholder:font-normal placeholder:text-gray-400 focus:bg-white focus:border-[#2D1347] focus:outline-none transition ${
                      hasFieldError('[name="fullName"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                    }`}
                  />
                </div>
                {renderInlineFieldError('[name="fullName"]')}
              </div>

              {/* 2. Nationality */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Nationality <span className="text-[#E11D48]">*</span>
                </label>
                <div className="relative">
                  <Globe size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    name="nationality"
                    required
                    placeholder="e.g. Nepali, Indian, American"
                    value={formData.nationality}
                    onChange={handleChange}
                    className={`w-full h-10 pl-9 pr-3 bg-gray-50 border rounded-xl text-xs text-gray-800 placeholder:text-[11px] placeholder:font-normal placeholder:text-gray-400 focus:bg-white focus:border-[#2D1347] focus:outline-none transition ${
                      hasFieldError('[name="nationality"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                    }`}
                  />
                </div>
                {renderInlineFieldError('[name="nationality"]')}
              </div>

              {/* 3. Email + Phone Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Email Address <span className="text-[#E11D48]">*</span>
                  </label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="email"
                      name="email"
                      required
                      placeholder="name@example.com"
                      value={formData.email}
                      onChange={handleChange}
                      className={`w-full h-10 pl-9 pr-3 bg-gray-50 border rounded-xl text-xs text-gray-800 placeholder:text-[11px] placeholder:font-normal placeholder:text-gray-400 focus:bg-white focus:border-[#2D1347] focus:outline-none transition ${
                        hasFieldError('[name="email"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                      }`}
                    />
                  </div>
                  {renderInlineFieldError('[name="email"]')}
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Phone / WhatsApp <span className="text-[#E11D48]">*</span>
                  </label>
                  <div
                    className={`flex items-stretch border rounded-xl bg-white focus-within:border-[#2D1347] focus-within:ring-2 focus-within:ring-purple-100 transition-all overflow-hidden h-10 ${
                      hasFieldError('[name="phone"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                    }`}
                  >
                    <select
                      name="phoneCode"
                      value={formData.phoneCode}
                      onChange={handleChange}
                      className="flex-shrink-0 bg-gray-50 border-r border-gray-200 px-2 text-xs font-bold text-[#2D1347] focus:outline-none cursor-pointer"
                      style={{ maxWidth: "110px" }}
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.iso} value={c.code}>
                          {isoToFlag(c.iso)} {c.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      name="phone"
                      required
                      placeholder="9851400000"
                      value={formData.phone}
                      onChange={handleChange}
                      className="flex-1 min-w-0 px-3 bg-white text-xs text-gray-800 placeholder:text-[11px] placeholder:font-normal placeholder:text-gray-400 focus:outline-none"
                    />
                  </div>
                  {renderInlineFieldError('[name="phone"]')}
                </div>
              </div>

              {/* 4. Travel Date(s) */}
              <div className={`grid grid-cols-1 ${showToDate ? "sm:grid-cols-2" : ""} gap-3`}>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isRegularRoute
                      ? "Travel Date"
                      : isRentalTwoWay
                        ? "Departure Date"
                        : isRentalOneWay
                          ? "Travel Date"
                          : "Travel Date (From)"}{" "}
                    <span className="text-[#E11D48]">*</span>
                  </label>
                  <div className="relative">
                    <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="date"
                      name="travelDateFrom"
                      required
                      min={(() => {
                        const earliestDay =
                          isRegularRoute && isTodayPastDepartureCutoff(vInfo?.startTime, 30)
                            ? getLocalTomorrowStr()
                            : getLocalTodayStr();
                        return vInfo?.availableFrom && vInfo.availableFrom > earliestDay
                          ? vInfo.availableFrom
                          : earliestDay;
                      })()}
                      max={vInfo?.availableTo || undefined}
                      value={formData.travelDateFrom || formData.travelDate}
                      onChange={(e) => {
                        const nextFrom = e.target.value;
                        if (formError) setFormError("");
                        if (errorTarget) setErrorTarget("");
                        releaseMySeatHolds();
                        setSelectedSeatIds([]);
                        setReturnSelectedSeatIds([]);
                        const currentTo = formData.travelDateTo;
                        const nextTo = showToDate && currentTo && nextFrom && currentTo < nextFrom ? nextFrom : currentTo;
                        if (isPrivateTrip) {
                          setRentalDays(calcInclusiveDays(nextFrom, nextTo));
                        }
                        setFormData((prev) => ({
                          ...prev,
                          travelDateFrom: nextFrom,
                          travelDate: nextFrom,
                          travelDateTo: showToDate ? nextTo : "",
                        }));
                      }}
                      className={`w-full h-10 pl-9 pr-3 bg-gray-50 border rounded-xl text-xs text-gray-800 focus:bg-white focus:border-[#2D1347] focus:outline-none transition ${
                        hasFieldError('[name="travelDateFrom"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                      }`}
                    />
                  </div>
                  {renderInlineFieldError('[name="travelDateFrom"]')}
                </div>

                {showToDate && (
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {isRegularRoute ? (
                        <>
                          Return Date <span className="text-[#E11D48]">*</span>
                        </>
                      ) : isRentalTwoWay ? (
                        <>
                          Arrival Date <span className="text-[#E11D48]">*</span>
                        </>
                      ) : (
                        <>
                          Travel Date (To) <span className="text-gray-400 font-normal">(Optional)</span>
                        </>
                      )}
                    </label>
                    <div className="relative">
                      <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                      <input
                        type="date"
                        name="travelDateTo"
                        required={isRegularRoundTrip || isRentalTwoWay}
                        value={formData.travelDateTo || ""}
                        min={(() => {
                          const earliestDay =
                            isRegularRoute && isTodayPastDepartureCutoff(vInfo?.startTime, 30)
                              ? getLocalTomorrowStr()
                              : getLocalTodayStr();
                          const fromDate = formData.travelDateFrom || formData.travelDate;
                          return fromDate && fromDate > earliestDay ? fromDate : earliestDay;
                        })()}
                        max={vInfo?.availableTo || undefined}
                        onChange={(e) => {
                          const nextTo = e.target.value;
                          if (formError) setFormError("");
                          if (errorTarget) setErrorTarget("");
                          const fromDate = formData.travelDateFrom || formData.travelDate;
                          if (returnSelectedSeatIds.length > 0) {
                            releaseMySeatHolds(returnSelectedSeatIds);
                            setReturnSelectedSeatIds([]);
                          }
                          if (isPrivateTrip) {
                            setRentalDays(nextTo ? calcInclusiveDays(fromDate, nextTo) : 1);
                          }
                          setFormData((prev) => ({
                            ...prev,
                            travelDateTo: nextTo,
                          }));
                        }}
                        className={`w-full h-10 pl-9 pr-3 bg-gray-50 border rounded-xl text-xs text-gray-800 focus:bg-white focus:border-[#2D1347] focus:outline-none transition ${
                          hasFieldError('[name="travelDateTo"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                        }`}
                      />
                    </div>
                    {renderInlineFieldError('[name="travelDateTo"]')}
                  </div>
                )}
              </div>

              {/* Regular Route Live Seat Selection */}
              {isRegularRoute && (
                <div
                  data-error-target="seats"
                  className={`bg-gray-50/90 border rounded-xl p-3 sm:p-3.5 space-y-3 ${
                    hasFieldError('[data-error-target="seats"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <span className="block text-xs font-bold text-[#200B3B]">
                        Select Seats
                      </span>
                      <span className="text-[10.5px] text-gray-500 font-medium">
                        {seatsLoading
                          ? "Loading live seat availability..."
                          : seatsForSelectedDate.length > 0
                            ? `${availableSeatsForDate.length} available of ${seatsForSelectedDate.length} seats`
                            : "No individual seat map for this date"}
                      </span>
                    </div>

                    {selectedSeatObjects.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10.5px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                          Selected: {selectedSeatObjects.map((s) => formatSeatDisplayName(s.seat_name)).join(", ")}
                        </span>
                        {Number.isFinite(minHoldRemainingMs) && minHoldRemainingMs > 0 && (
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded-full inline-flex items-center gap-1">
                            <Clock size={10} />
                            Hold: {formatHoldCountdown(minHoldRemainingMs)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Seat Legend */}
                  {!seatsLoading && seatsForSelectedDate.length > 0 && (
                    <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold text-gray-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded border border-purple-300 bg-white inline-block" />
                        Available
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
                        Selected
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-amber-300 border border-amber-500 inline-block" />
                        On Hold
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-red-500 border border-red-600 inline-block" />
                        Booked
                      </span>
                    </div>
                  )}

                  {/* Seat Grid */}
                  {seatsLoading ? (
                    <div className="py-4 text-center text-xs text-gray-500 font-medium">
                      Checking seat availability...
                    </div>
                  ) : seatsForSelectedDate.length > 0 ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-48 overflow-y-auto pr-1">
                      {seatsForSelectedDate.map((seat) => {
                        const isBooked = Boolean(seat.is_booked);
                        const isHeld = !isBooked && isSeatHeldByOther(seat);
                        const isUnavailable = isBooked || isHeld;
                        const isSelected = !isUnavailable && selectedSeatIds.includes(seat.id);
                        return (
                          <button
                            key={seat.id}
                            type="button"
                            disabled={isUnavailable}
                            onClick={() => {
                              if (isUnavailable) return;
                              const freshHolds = readActiveSeatHolds();
                              const existingHold = freshHolds[String(seat.id)];
                              if (
                                existingHold &&
                                existingHold.expiresAt > Date.now() &&
                                existingHold.holderId !== sessionHolderId
                              ) {
                                setHeldSeatsMap(freshHolds);
                                setFormError(
                                  `Seat ${seat.seat_name} was just held by another user for 5 minutes.`
                                );
                                return;
                              }

                              if (selectedSeatIds.includes(seat.id)) {
                                releaseMySeatHolds([seat.id]);
                                setSelectedSeatIds((prev) => prev.filter((id) => id !== seat.id));
                              } else {
                                const updated = {
                                  ...freshHolds,
                                  [String(seat.id)]: {
                                    holderId: sessionHolderId,
                                    expiresAt: Date.now() + SEAT_HOLD_DURATION_MS,
                                  },
                                };
                                writeActiveSeatHolds(updated);
                                setHeldSeatsMap(updated);
                                setFormError("");
                                setSelectedSeatIds((prev) => [...prev, seat.id]);
                              }
                            }}
                            title={
                              isBooked
                                ? `${formatSeatDisplayName(seat.seat_name)} — Booked`
                                : isHeld
                                  ? `${formatSeatDisplayName(seat.seat_name)} — On Hold (5-minute lock by another user)`
                                  : `${formatSeatDisplayName(seat.seat_name)} — Available (${displayPrice(
                                    Number(seat.price) || basePriceNum,
                                    selectedCurrency,
                                    nprPerOneDollar,
                                    nprPerOneINR
                                  )})`
                            }
                            className={`px-2 py-2 rounded-xl border text-center transition-all ${isBooked
                              ? "bg-red-50 border-red-300 text-red-600 cursor-not-allowed opacity-85"
                              : isHeld
                                ? "bg-amber-100 border-amber-400 text-amber-800 cursor-not-allowed"
                                : isSelected
                                  ? "bg-emerald-600 border-emerald-600 text-white shadow-sm cursor-pointer"
                                  : "bg-white border-purple-200 text-[#200B3B] hover:border-emerald-500 hover:bg-emerald-50/40 cursor-pointer"
                              }`}
                          >
                            <span className="block text-xs font-extrabold leading-tight">
                              {formatSeatDisplayName(seat.seat_name)}
                            </span>
                            <span
                              className={`block text-[9px] font-semibold mt-0.5 ${isBooked
                                ? "text-red-500 font-bold"
                                : isHeld
                                  ? "text-amber-700 font-bold"
                                  : isSelected
                                    ? "text-emerald-100"
                                    : "text-gray-500"
                                }`}
                            >
                              {isBooked
                                ? "Booked"
                                : isHeld
                                  ? "On Hold"
                                  : displayPrice(
                                    Number(seat.price) || basePriceNum,
                                    selectedCurrency,
                                    nprPerOneDollar,
                                    nprPerOneINR
                                  )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium">
                      No seat inventory is listed for this date. You can select passenger count below or leave a seat request in Special Notes.
                    </div>
                  )}

                  {/* Exceptional Case: All seats booked OR user needs more seats than available */}
                  {!seatsLoading && (
                    <div className="pt-2 border-t border-gray-200 space-y-2">
                      {availableSeatsForDate.length === 0 && seatsForSelectedDate.length > 0 && (
                        <p className="text-[11px] font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                          All seats for {activeSeatDate} are currently booked. Leave a message in Special Notes / Description below to request extra seats if available.
                        </p>
                      )}
                      <label className="flex items-start gap-2 text-[11px] text-gray-700 font-medium cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={requestExtraSeats}
                          onChange={(e) => setRequestExtraSeats(e.target.checked)}
                          className="mt-0.5 rounded text-[#E11D48] focus:ring-[#E11D48] cursor-pointer"
                        />
                        <span>
                          Need more seats than available? Check this and mention your required seat count in{" "}
                          <strong className="text-[#200B3B]">Special Notes / Description</strong> below.
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Regular Route Return Date Live Seat Selection (when Round Trip) */}
              {isRegularRoute && isRoundTrip && returnSeatDate && returnSeatsForDate.length > 0 && (
                <div data-error-target="return-seats" className="bg-gray-50/90 border border-gray-200 rounded-xl p-3 sm:p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <span className="block text-xs font-bold text-[#200B3B]">
                        Select Return Seats ({returnSeatDate})
                      </span>
                      <span className="text-[10.5px] text-gray-500 font-medium">
                        {`${availableReturnSeatsForDate.length} available of ${returnSeatsForDate.length} seats`}
                      </span>
                    </div>
                    {returnSelectedSeatObjects.length > 0 && (
                      <span className="text-[10.5px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                        Return: {returnSelectedSeatObjects.map((s) => formatSeatDisplayName(s.seat_name)).join(", ")}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-48 overflow-y-auto pr-1">
                    {returnSeatsForDate.map((seat) => {
                      const isBooked = Boolean(seat.is_booked);
                      const isHeld = !isBooked && isSeatHeldByOther(seat);
                      const isUnavailable = isBooked || isHeld;
                      const isSelected = !isUnavailable && returnSelectedSeatIds.includes(seat.id);
                      return (
                        <button
                          key={seat.id}
                          type="button"
                          disabled={isUnavailable}
                          onClick={() => {
                            if (isUnavailable) return;
                            const freshHolds = readActiveSeatHolds();
                            const existingHold = freshHolds[String(seat.id)];
                            if (
                              existingHold &&
                              existingHold.expiresAt > Date.now() &&
                              existingHold.holderId !== sessionHolderId
                            ) {
                              setHeldSeatsMap(freshHolds);
                              setFormError(`Seat ${seat.seat_name} was just held by another user for 5 minutes.`);
                              return;
                            }
                            if (returnSelectedSeatIds.includes(seat.id)) {
                              releaseMySeatHolds([seat.id]);
                              setReturnSelectedSeatIds((prev) => prev.filter((id) => id !== seat.id));
                            } else {
                              const updated = {
                                ...freshHolds,
                                [String(seat.id)]: {
                                  holderId: sessionHolderId,
                                  expiresAt: Date.now() + SEAT_HOLD_DURATION_MS,
                                },
                              };
                              writeActiveSeatHolds(updated);
                              setHeldSeatsMap(updated);
                              setFormError("");
                              setReturnSelectedSeatIds((prev) => [...prev, seat.id]);
                            }
                          }}
                          className={`px-2 py-2 rounded-xl border text-center transition-all ${isBooked
                            ? "bg-red-50 border-red-300 text-red-600 cursor-not-allowed opacity-85"
                            : isHeld
                              ? "bg-amber-100 border-amber-400 text-amber-800 cursor-not-allowed"
                              : isSelected
                                ? "bg-emerald-600 border-emerald-600 text-white shadow-sm cursor-pointer"
                                : "bg-white border-purple-200 text-[#200B3B] hover:border-emerald-500 hover:bg-emerald-50/40 cursor-pointer"
                            }`}
                        >
                          <span className="block text-xs font-extrabold leading-tight">
                            {formatSeatDisplayName(seat.seat_name)}
                          </span>
                          <span
                            className={`block text-[9px] font-semibold mt-0.5 ${isBooked
                              ? "text-red-500 font-bold"
                              : isHeld
                                ? "text-amber-700 font-bold"
                                : isSelected
                                  ? "text-emerald-100"
                                  : "text-gray-500"
                              }`}
                          >
                            {isBooked
                              ? "Booked"
                              : isHeld
                                ? "On Hold"
                                : displayPrice(
                                  Number(seat.price) || returnBasePriceNum,
                                  selectedCurrency,
                                  nprPerOneDollar,
                                  nprPerOneINR
                                )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Vehicle Rental: Per Day Option (Private only) & Passenger Count */}
              {!isRegularRoute && (
                <div
                  data-error-target="passengers"
                  className={`bg-gray-50/90 border rounded-xl p-3 sm:p-3.5 space-y-3 ${
                    hasFieldError('[data-error-target="passengers"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                  }`}
                >
                  {/* Per Day Selector (only for Private trips) */}
                  {isPrivateTrip && (
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex-1 min-w-[200px]">
                        <label className="block text-xs font-bold text-gray-800">
                          No. of Days
                        </label>
                        <span className="text-[10.5px] text-gray-500 font-medium">
                          Vehicle rental is priced per day
                        </span>
                      </div>

                      <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl p-1 shadow-2xs">
                        <button
                          type="button"
                          disabled={rentalDays <= 1}
                          onClick={() => {
                            const nextDays = Math.max(1, rentalDays - 1);
                            setRentalDays(nextDays);
                            const fromDate = formData.travelDateFrom || formData.travelDate;
                            if (fromDate) {
                              const nextTo = addDaysToDateStr(fromDate, nextDays);
                              setFormData((prev) => ({ ...prev, travelDateTo: nextTo }));
                            }
                          }}
                          className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-10 text-center font-black text-sm text-[#200B3B]">
                          {rentalDays}
                        </span>
                        <button
                          type="button"
                          disabled={(() => {
                            if (rentalDays >= 90) return true;
                            const fromDate = formData.travelDateFrom || formData.travelDate;
                            if (fromDate && vInfo?.availableTo) {
                              return addDaysToDateStr(fromDate, rentalDays + 1) > vInfo.availableTo;
                            }
                            return false;
                          })()}
                          onClick={() => {
                            const nextDays = Math.min(90, rentalDays + 1);
                            setRentalDays(nextDays);
                            const fromDate = formData.travelDateFrom || formData.travelDate;
                            if (fromDate) {
                              const nextTo = addDaysToDateStr(fromDate, nextDays);
                              setFormData((prev) => ({ ...prev, travelDateTo: nextTo }));
                            }
                          }}
                          className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Passengers Count (informational up to vehicle capacity) */}
                  <div className={`flex items-center justify-between gap-3 flex-wrap ${isPrivateTrip ? "pt-2 border-t border-gray-200" : ""}`}>
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-bold text-gray-800">
                        No. of Passengers <span className="text-[10px] font-normal text-gray-400">(Max {totalSeats} seats)</span>
                      </label>
                    </div>

                    <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl p-1 shadow-2xs">
                      <button
                        type="button"
                        disabled={passengersCount <= 1}
                        onClick={() => setPassengersCount((prev) => Math.max(1, prev - 1))}
                        className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-8 text-center font-black text-sm text-[#200B3B]">
                        {passengersCount}
                      </span>
                      <button
                        type="button"
                        disabled={passengersCount >= totalSeats}
                        onClick={() => setPassengersCount((prev) => Math.min(totalSeats, prev + 1))}
                        className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Regular Route Fallback Passengers Count (only if no seat map for selected date) */}
              {isRegularRoute && seatsForSelectedDate.length === 0 && (
                <div className="bg-gray-50/90 border border-gray-200 rounded-xl p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-bold text-gray-800">
                        {isRoundTrip ? "No. of Passengers — Travel (Seats)" : "No. of Passengers (Seats)"}
                      </label>
                    </div>

                    <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl p-1 shadow-2xs">
                      <button
                        type="button"
                        disabled={passengersCount <= 1}
                        onClick={() => setPassengersCount((prev) => Math.max(1, prev - 1))}
                        className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-8 text-center font-black text-sm text-[#200B3B]">
                        {passengersCount}
                      </span>
                      <button
                        type="button"
                        disabled={passengersCount >= maxSeatsSelectable}
                        onClick={() => {
                          if (passengersCount < maxSeatsSelectable) {
                            setPassengersCount((prev) => prev + 1);
                          }
                        }}
                        className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {passengersCount >= availableSeats && (
                    <p className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                      Maximum available seats reached ({availableSeats} available).
                    </p>
                  )}

                  {isRoundTrip && returnSeatsForDate.length === 0 && (
                    <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-gray-200">
                      <div className="flex-1 min-w-[200px]">
                        <label className="block text-xs font-bold text-gray-800">
                          No. of Passengers — Return (Seats)
                        </label>
                      </div>

                      <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl p-1 shadow-2xs">
                        <button
                          type="button"
                          disabled={returnPassengersCount <= 1}
                          onClick={() => setReturnPassengersCount((prev) => Math.max(1, prev - 1))}
                          className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-8 text-center font-black text-sm text-[#200B3B]">
                          {returnPassengersCount}
                        </span>
                        <button
                          type="button"
                          disabled={returnPassengersCount >= maxSeatsSelectable}
                          onClick={() => {
                            if (returnPassengersCount < maxSeatsSelectable) {
                              setReturnPassengersCount((prev) => prev + 1);
                            }
                          }}
                          className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1.5 border-t border-gray-200 text-xs">
                    <span className="text-gray-600 font-medium text-[11px]">
                      {isRoundTrip
                        ? `Travel (${passengersCount}) + Return (${returnPassengersCount}) × ${unitPriceFormatted}:`
                        : `${unitPriceFormatted} × ${passengersCount} passenger${passengersCount > 1 ? "s" : ""}:`}
                    </span>
                    <span className="font-extrabold text-[#E11D48] text-xs">
                      {totalPriceFormatted}
                    </span>
                  </div>
                </div>
              )}

              {/* Regular Route Round Trip Return Passengers (when outbound has seat map, but return date has no seat map) */}
              {isRegularRoute && isRoundTrip && seatsForSelectedDate.length > 0 && returnSeatsForDate.length === 0 && (
                <div className="bg-gray-50/90 border border-gray-200 rounded-xl p-3 sm:p-3.5">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-bold text-gray-800">
                        No. of Passengers — Return (Seats)
                      </label>
                    </div>
                    <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl p-1 shadow-2xs">
                      <button
                        type="button"
                        disabled={returnPassengersCount <= 1}
                        onClick={() => setReturnPassengersCount((prev) => Math.max(1, prev - 1))}
                        className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-8 text-center font-black text-sm text-[#200B3B]">
                        {returnPassengersCount}
                      </span>
                      <button
                        type="button"
                        disabled={returnPassengersCount >= maxSeatsSelectable}
                        onClick={() => {
                          if (returnPassengersCount < maxSeatsSelectable) {
                            setReturnPassengersCount((prev) => prev + 1);
                          }
                        }}
                        className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm text-[#2D1347] flex items-center justify-center transition-all cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Private trip info badge */}
              {isPrivateTrip && (
                <div className="bg-purple-50/60 border border-purple-200 rounded-xl p-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-purple-800">Private Vehicle Booking</p>
                    <p className="text-[10.5px] text-purple-600 font-medium mt-0.5">
                      Reserves the whole vehicle — capacity up to {totalSeats} seats. Priced per day.
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="text-base font-black text-[#E11D48]">{unitPriceFormatted}</span>
                    <span className="text-[10px] font-semibold text-gray-400 block">/ day</span>
                  </div>
                </div>
              )}

              {/* 5. Pickup Location */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Pickup / Hotel in Nepal <span className="text-gray-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    name="pickupAddress"
                    placeholder="e.g. Kathmandu Airport or Thamel Hotel"
                    value={formData.pickupAddress}
                    onChange={handleChange}
                    className="w-full h-10 pl-9 pr-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder:text-[11px] placeholder:font-normal placeholder:text-gray-400 focus:bg-white focus:border-[#2D1347] focus:outline-none transition"
                  />
                </div>
              </div>

              {/* 5b. Travel Purpose (Required by backend for VEHICLE bookings) */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Travel Purpose <span className="text-[#E11D48]">*</span>
                </label>
                <div className="relative">
                  <Compass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <select
                    name="travelPurposeId"
                    required
                    disabled={travelPurposesLoading}
                    value={selectedTravelPurposeId}
                    onChange={(e) => {
                      setSelectedTravelPurposeId(e.target.value);
                      if (formError) setFormError("");
                      if (errorTarget) setErrorTarget("");
                    }}
                    className={`w-full h-10 pl-9 pr-3 bg-gray-50 border rounded-xl text-xs text-gray-800 focus:bg-white focus:border-[#2D1347] focus:outline-none transition disabled:opacity-60 ${
                      hasFieldError('[name="travelPurposeId"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                    }`}
                  >
                    <option value="">
                      {travelPurposesLoading
                        ? "Loading travel purposes..."
                        : travelPurposes.length === 0
                          ? "No travel purposes available"
                          : "Select travel purpose"}
                    </option>
                    {travelPurposes.map((purpose) => (
                      <option key={purpose.id} value={String(purpose.id)}>
                        {purpose.name}
                      </option>
                    ))}
                  </select>
                </div>
                {renderInlineFieldError('[name="travelPurposeId"]')}
              </div>

              {/* 6. Special Notes / Seat Request Description */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  {isRegularRoute
                    ? "Special Notes / Extra Seat Request Description"
                    : "Dietary / Health Notes"}{" "}
                  <span className="text-gray-400 font-normal">
                    {isRegularRoute && (requestExtraSeats || (seatsForSelectedDate.length > 0 && availableSeatsForDate.length === 0))
                      ? "(Required for extra/unavailable seat request)"
                      : "(Optional)"}
                  </span>
                </label>
                <div className="relative">
                  <MessageSquare size={14} className="absolute left-3 top-3 text-gray-400 pointer-events-none" />
                  <textarea
                    name="specialNotes"
                    rows={2}
                    placeholder={
                      isRegularRoute
                        ? "e.g. Need 4 seats together, or requesting 2 additional seats if available…"
                        : "e.g. Vegetarian meals, high-altitude preparation, extra porter…"
                    }
                    value={formData.specialNotes}
                    onChange={handleChange}
                    className={`w-full pl-9 pr-3 py-2.5 bg-gray-50 border rounded-xl text-xs text-gray-800 placeholder:text-[11px] placeholder:font-normal placeholder:text-gray-400 focus:bg-white focus:border-[#2D1347] focus:outline-none transition resize-none ${
                      hasFieldError('[name="specialNotes"]') ? "border-red-500 ring-2 ring-red-200" : "border-gray-200"
                    }`}
                  />
                </div>
                {renderInlineFieldError('[name="specialNotes"]')}
              </div>

              {/* 7. Attach Documents (Vehicle Rental only; not required for Regular Route) */}
              {!isRegularRoute && (
                <div data-error-target="document">
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Attach Documents <span className="text-gray-400 font-normal">(ID / Passport / Driving License)</span>
                  </label>
                  <div
                    onDrop={handleDrop}
                    onDragOver={(e) => e.preventDefault()}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-3 text-center bg-gray-50/50 hover:bg-pink-50/20 transition cursor-pointer ${
                      hasFieldError('[data-error-target="document"]')
                        ? "border-red-500 ring-2 ring-red-200 bg-red-50/40"
                        : "border-gray-200 hover:border-[#E11D48]"
                    }`}
                  >
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      multiple
                      className="hidden"
                      accept=".jpg,.jpeg,.png,.pdf,.docx"
                    />
                    <UploadCloud size={18} className="mx-auto text-gray-400 mb-1" />
                    <p className="text-xs text-gray-500">
                      Drag &amp; drop or <span className="text-[#E11D48] font-semibold">Browse</span>
                      <span className="text-gray-400 ml-1">· JPG, PNG, PDF up to 10MB</span>
                    </p>
                  </div>

                  {uploadedFiles.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {uploadedFiles.map((file, idx) => (
                        <div key={idx} className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText size={13} className="text-[#E11D48] flex-shrink-0" />
                            <span className="text-xs font-medium text-gray-700 truncate">{file.name}</span>
                            <span className="text-[10px] text-gray-400 flex-shrink-0">({(file.size / 1024).toFixed(0)} KB)</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFile(idx)}
                            className="text-gray-400 hover:text-red-500 transition-colors ml-2 flex-shrink-0 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {renderInlineFieldError('[data-error-target="document"]')}
                </div>
              )}

              {/* 8. Price / Estimated Total */}
              <div className="flex items-center justify-between bg-[#FAF8FF] border border-purple-100 rounded-xl px-4 py-3">
                <div className="w-full">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    {!isRegularRoute
                      ? isPrivateTrip
                        ? `Estimated Total (${rentalDays} Day${rentalDays > 1 ? "s" : ""} × ${unitPriceFormatted} / day)`
                        : isRentalTwoWay
                          ? `Estimated Total (Round Trip)`
                          : `Estimated Total (One Way · Per Trip)`
                      : isRoundTrip
                        ? `Estimated Total (Round Trip · Travel + Return)`
                        : selectedSeatObjects.length > 0
                          ? `Estimated Total (One Way · ${selectedSeatObjects.length} Seat${selectedSeatObjects.length > 1 ? "s" : ""}: ${selectedSeatObjects.map((s) => formatSeatDisplayName(s.seat_name)).join(", ")})`
                          : `Estimated Total (One Way · ${effectivePassengersCount} Person${effectivePassengersCount > 1 ? "s" : ""} × ${unitPriceFormatted} / seat)`}
                  </p>
                  {isRegularRoute && isRoundTrip && (
                    <p className="text-[11px] font-semibold text-gray-600 mt-0.5">
                      Travel: {effectivePassengersCount} {selectedSeatObjects.length > 0 ? "seat(s)" : "person(s)"} ({displayPrice(outboundRegularNpr, selectedCurrency, nprPerOneDollar, nprPerOneINR)}) + Return: {effectiveReturnPassengersCount} {returnSelectedSeatObjects.length > 0 ? "seat(s)" : "person(s)"} ({displayPrice(returnRegularNpr, selectedCurrency, nprPerOneDollar, nprPerOneINR)})
                    </p>
                  )}
                  <p className="text-xl font-black text-[#2D1347]">{totalPriceFormatted}</p>
                </div>
              </div>

              {/* Terms */}
              <div>
                <label
                  className={`flex items-start gap-2 text-xs cursor-pointer select-none rounded-xl p-2 -m-2 transition ${
                    hasFieldError('[name="termsAgreed"]')
                      ? "bg-red-50 border border-red-300 text-red-700"
                      : "text-gray-600"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="termsAgreed"
                    checked={formData.termsAgreed}
                    onChange={handleChange}
                    className="mt-0.5 rounded text-[#E11D48] focus:ring-[#E11D48] cursor-pointer"
                  />
                  <span>
                    I agree to Trip Himalaya's booking terms, 24-hour cancellation policy, and confirm the traveler information is accurate.
                  </span>
                </label>
                {renderInlineFieldError('[name="termsAgreed"]')}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-sm py-3 rounded-xl flex items-center justify-center gap-2 shadow-md shadow-pink-900/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Send size={15} className="animate-pulse" />
                    <span>Processing Booking…</span>
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    <span>Book This Trip</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default VehicleRentalBookingModal;
