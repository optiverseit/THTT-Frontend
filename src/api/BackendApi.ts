import axiosInstance from "../services/axiosinstance";
import axios from "axios";

export const registerUser = (userData: any) => {
  return axiosInstance.post("auth/register", userData);
};

export const verifyEmailOtp = (data: {
  email: string;
  otp: string;

}) => {
  return axiosInstance.post("/auth/verify-email-otp", data);
};

export const loginUser = (loginData: any) => {
  return axiosInstance.post("/auth/login", loginData);
};

export const googleLogin = (idToken: any) => {
  return axiosInstance.post("/auth/google", {
    id_token: idToken,
  });
};

export const forgotPassword = (email: string) => {
  return axiosInstance.post("/auth/forgot-password", {
    email,
  });
};

export const verifyResetOtp = (
  email: string,
  otp: string
) => {
  return axiosInstance.post("/auth/verify-reset-otp", {
    email,
    otp,
  });
};

export const resetPassword = (
  email: string,
  resetToken: string,
  password: string,
  passwordConfirmation: string
) => {
  return axiosInstance.post("/auth/reset-password", {
    email,
    reset_token: resetToken,
    password,
    password_confirmation: passwordConfirmation,
  });
};

export const updateUserProfile = (data: any) => {
  return axiosInstance.put("/profile", data);
};

export const uploadUserProfilePicture = (data: FormData) => {
  return axiosInstance.post("/profile/avatar", data, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};

export const getUserById = (id: number | string) => {
  return axiosInstance.get(`/user/show/${id}`);
};

export const getPackagesByCategory = (category: string, page = 1) => {
  return axiosInstance.get("/packageByCategory", {
    params: {
      category,
      page,
    },
  });
};

// BOOKING API
export const createBooking = (bookingData: any) => {
  return axiosInstance.post("/bookings", bookingData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};

export const getMyBookings = (page = 1) => {
  return axiosInstance.get("/my-bookings", {
    params: {
      page,
    },
  });
};

export const initiatePayment = (data: {
  booking_id?: number;
  work_permit_id?: number;
  visa_application_id?: number;
  insurance_application_id?: number;
  hotel_booking_id?: number;
  provider: "ESEWA" | "KHALTI" | "PAYLATER";
}) => {
  return axiosInstance.post("/payments/initiate", data);
};

// ==============================
// PUBLIC CATEGORIES
// ==============================

export const getCategories = () => {
  return axiosInstance.get("/categories");
};


// ==============================
// PUBLIC PACKAGES
// ==============================

export const getPackages = (params?: any) => {
  return axiosInstance.get("/packages", { params });
};

export const getPackageById = (id: number | string) => {
  return axiosInstance.get(`/packages/${id}`);
};



// ==========================================
// PACKAGE INCLUSIONS
// ==========================================

export const getPackageInclusions = (
  packageId: number | string
) => {
  return axiosInstance.get(
    `/packages/${packageId}/inclusions`
  );
};


// ==========================================
// PACKAGE EXCLUSIONS
// ==========================================

export const getPackageExclusions = (
  packageId: number | string
) => {
  return axiosInstance.get(
    `/packages/${packageId}/exclusions`
  );
};


// ==========================================
// PACKAGE RESTRICTIONS
// ==========================================

export const getPackageRestrictions = (
  packageId: number | string
) => {
  return axiosInstance.get(
    `/packages/${packageId}/restrictions`
  );
};


// ==========================================
// WHAT TO BRING
// ==========================================

export const getPackageWhatToBring = (
  packageId: number | string
) => {
  return axiosInstance.get(
    `/packages/${packageId}/what-to-bring`
  );
};


// ==========================================
// FAQS
// ==========================================

export const getPackageFaqs = (
  packageId: number | string
) => {
  return axiosInstance.get(
    `/packages/${packageId}/faqs`
  );
};


// ==========================================
// PRICING TIERS
// ==========================================

export const getPackagePricingTiers = (
  packageId: number | string
) => {
  return axiosInstance.get(
    `/packages/${packageId}/pricing-tiers`
  );
};


// ==========================================
// ITINERARIES
// ==========================================

export const getPackageItineraries = (
  packageId: number | string
) => {
  return axiosInstance.get(
    `/packages/${packageId}/itineraries`
  );
};


// ==========================================
// HIGHLIGHTS
// ==========================================

export const getPackageHighlights = (
  packageId: number | string
) => {
  return axiosInstance.get(
    `/packages/${packageId}/highlights`
  );
};

export const getPublicPackageTestimonials = (packageId: string | number) => {
  return axiosInstance.get(`/package-public-testimonials/${packageId}`);
};
export const getPublicPackagePolicies = (packageId: string | number) => {
  return axiosInstance.get(`/package-public-policies/${packageId}`);
};
export const getPublicPackageGallery = (packageId: string | number) => {
  return axiosInstance.get(`/package-public-gallery/${packageId}`);
};

// Helper: derive backend root URL (strips trailing /api from VITE_BASE_URL)
// e.g.  https://thtt-backend.triphimalaya.com.np/api  →  https://thtt-backend.triphimalaya.com.np
import { getBackendRootUrl } from "../config/env";


// ==========================================
// PACKAGE PUBLIC TESTIMONIALS
// Route: /package-public-testimonials/{packageId}
// Lives OUTSIDE the /api prefix in Laravel.
// We use axiosInstance with an absolute URL so that:
//   1. The /api baseURL is bypassed (axios uses absolute URLs as-is)
//   2. Auth interceptors still run, satisfying CORS preflight
// ==========================================

export const getPackagePublicTestimonials = (
  packageId: number | string
) => {
  return axiosInstance
    .get(`/package-public-testimonials/${packageId}`)
    .catch(() => {
      const rootUrl = getBackendRootUrl();
      return axiosInstance.get(
        `${rootUrl}/package-public-testimonials/${packageId}`
      );
    });
};


// ==========================================
// PACKAGE PUBLIC POLICIES
// Route: /package-public-policies/{packageId}
// ==========================================

export const getPackagePublicPolicies = (
  packageId: number | string
) => {
  return axiosInstance
    .get(`/package-public-policies/${packageId}`)
    .catch(() => {
      const rootUrl = getBackendRootUrl();
      return axiosInstance.get(
        `${rootUrl}/package-public-policies/${packageId}`
      );
    });
};


// ==========================================
// PACKAGE PUBLIC GALLERY
// Route: /package-public-gallery/{packageId}
// ==========================================

export const getPackagePublicGallery = (
  packageId: number | string
) => {
  return axiosInstance
    .get(`/package-public-gallery/${packageId}`)
    .catch(() => {
      const rootUrl = getBackendRootUrl();
      return axiosInstance.get(
        `${rootUrl}/package-public-gallery/${packageId}`
      );
    });
};


// VEHICLES
// PUBLIC - active vehicles for frontend
export type VehicleServiceMode = "vehicle-rental" | "regular-route";

export interface BackendVehicleImage {
  id?: number;
  vehicle_id?: number;
  image?: string;
  image_url?: string;
  url?: string;
  secure_url?: string;
  image_public_id?: string;
  display_order?: number;
}

export interface BackendVehicleRentalInfo {
  id: number;
  rental_type?: string; // "ONE_WAY" | "ROUND_TRIP" | "PRIVATE"
  from_location?: string;
  to_location?: string;
  price?: number | string;
  status?: string;
  available_from?: string | null;
  available_to?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BackendVehicleRouteInfo {
  id: number;
  from_location?: string;
  to_location?: string;
  start_time?: string | null;
  end_time?: string | null;
  price?: number | string | null;
  status?: string;
  available_from?: string | null;
  available_to?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BackendVehicleSeat {
  id: number;
  rental_route_vehicle_id: number;
  travel_date: string;
  seat_name: string;
  price: number | string;
  is_booked: boolean;
  is_held?: boolean;
  held_until?: string | null;
  held_by?: number | string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BackendRentalRouteVehicle {
  id: number;
  vehicle_id: number;
  route_id?: number | null;
  rental_id?: number | null;
  status?: string;
  total_seats_count?: number | string | null;
  available_seats_count?: number | string | null;
  total_capacity?: number | string | null;
  price?: number | string | null;
  rental?: BackendVehicleRentalInfo | null;
  route?: BackendVehicleRouteInfo | null;
  seats?: BackendVehicleSeat[];
}

export interface BackendVehicleRecord {
  id: number | string;
  name?: string;
  title?: string;
  slug?: string;
  vehicle_type?: string;
  fuel_type?: string;
  capacity?: number | string;
  bags_per_person?: number | string;
  max_luggage_kg?: number | string | null;
  description?: string | null;
  display_order?: number;
  status?: string;
  created_at?: string;
  updated_at?: string;
  images?: Array<string | BackendVehicleImage>;
  rental_route_vehicles?: BackendRentalRouteVehicle[];
  [key: string]: any;
}

export const getAllVehicles = (params?: any) => {
  return axiosInstance.get("/vehicles", { params });
};

let allVehiclesCache: { data: BackendVehicleRecord[]; expiresAt: number } | null = null;
let allVehiclesInFlight: Promise<BackendVehicleRecord[]> | null = null;
const VEHICLES_CACHE_TTL_MS = 15_000;

const fetchAllActiveVehicles = async (): Promise<BackendVehicleRecord[]> => {
  if (allVehiclesCache && Date.now() < allVehiclesCache.expiresAt) {
    return allVehiclesCache.data;
  }
  if (allVehiclesInFlight) {
    return allVehiclesInFlight;
  }

  allVehiclesInFlight = (async () => {
    const firstRes = await getAllVehicles({ page: 1 });
    const firstPage = firstRes.data?.data;
    const firstItems: BackendVehicleRecord[] = Array.isArray(firstPage?.data)
      ? firstPage.data
      : Array.isArray(firstPage)
      ? firstPage
      : Array.isArray(firstRes.data)
      ? firstRes.data
      : [];

    let allVehicles = [...firstItems];
    const lastPage = Number(firstPage?.last_page || 1);
    if (lastPage > 1) {
      const pageRequests = [];
      for (let p = 2; p <= lastPage; p++) {
        pageRequests.push(getAllVehicles({ page: p }));
      }
      const pageResponses = await Promise.all(pageRequests);
      pageResponses.forEach((res) => {
        const items = res.data?.data?.data ?? res.data?.data ?? [];
        if (Array.isArray(items)) {
          allVehicles = allVehicles.concat(items);
        }
      });
    }

    allVehiclesCache = {
      data: allVehicles,
      expiresAt: Date.now() + VEHICLES_CACHE_TTL_MS,
    };
    return allVehicles;
  })().finally(() => {
    allVehiclesInFlight = null;
  });

  return allVehiclesInFlight;
};

/**
 * Fetch all active vehicle pages and split by service mode:
 * - "vehicle-rental": vehicles with rental_route_vehicles[].rental (or legacy vehicles without routes)
 * - "regular-route": vehicles with rental_route_vehicles[].route
 */
export const getVehiclesByServiceMode = async (
  mode: VehicleServiceMode
): Promise<BackendVehicleRecord[]> => {
  const allVehicles = await fetchAllActiveVehicles();

  return allVehicles.filter((vehicle) => {
    const rrvList = Array.isArray(vehicle.rental_route_vehicles)
      ? vehicle.rental_route_vehicles
      : [];

    if (mode === "regular-route") {
      return rrvList.some(
        (rrv) =>
          rrv &&
          rrv.route !== null &&
          rrv.route !== undefined &&
          (!rrv.status || rrv.status.toUpperCase() === "ACTIVE") &&
          (!rrv.route.status || rrv.route.status.toUpperCase() === "ACTIVE")
      );
    }

    // "vehicle-rental"
    const hasRental = rrvList.some(
      (rrv) =>
        rrv &&
        rrv.rental !== null &&
        rrv.rental !== undefined &&
        (!rrv.status || rrv.status.toUpperCase() === "ACTIVE") &&
        (!rrv.rental.status || rrv.rental.status.toUpperCase() === "ACTIVE")
    );
    const hasRoute = rrvList.some((rrv) => rrv && rrv.route !== null && rrv.route !== undefined);
    // Include vehicles with active rental entries, or legacy vehicles with no route/rental assignments yet
    return hasRental || (!hasRoute && rrvList.length === 0);
  });
};

export const getVehicleRentals = () => getVehiclesByServiceMode("vehicle-rental");

export const getRegularRouteVehicles = () => getVehiclesByServiceMode("regular-route");

export const getVehicleById = (id: number | string) => {
  return axiosInstance.get(`/vehicles/${id}`);
};

export interface BackendTravelPurpose {
  id: number;
  name: string;
  status?: string;
}

export const getTravelPurposes = () => {
  return axiosInstance.get("/travel-purposes");
};

const vehicleDetailCache = new Map<string, BackendVehicleRecord>();

export const getCachedVehicleDetail = (id: number | string): BackendVehicleRecord | undefined => {
  return vehicleDetailCache.get(String(id));
};

export const setCachedVehicleDetail = (id: number | string, data: BackendVehicleRecord) => {
  if (data) {
    vehicleDetailCache.set(String(id), data);
  }
};

export const prefetchVehicleDetails = async (ids: Array<number | string>) => {
  const uniqueIds = Array.from(new Set(ids.map((id) => String(id)))).filter(
    (id) => id && !vehicleDetailCache.has(id)
  );
  if (uniqueIds.length === 0) return;

  await Promise.allSettled(
    uniqueIds.map(async (id) => {
      try {
        const res = await getVehicleById(id);
        const detail = res?.data?.data || res?.data;
        if (detail && detail.id) {
          vehicleDetailCache.set(id, detail);
        }
      } catch {
        // Ignore background prefetch errors
      }
    })
  );
};


// WORK PERMIT

// WORK PERMIT DOCUMENT REQUIREMENTS - PUBLIC
// ======================================================

// List page:
// unique country + permit type combinations
export const getGroupedWorkPermitCountries = () => {
  return axiosInstance.get(
    "/permit-document-requirements/grouped"
  );
};

// Detail page + booking modal:
// documents for selected country + selected permit type
export const getWorkPermitDocumentRequirementsByType = (
  countryId: number | string,
  permitType: string
) => {
  return axiosInstance.get(
    `/permit-document-requirements/${countryId}/${permitType}`
  );
};

export const getCountries = () => {
  return axiosInstance.get("/countries");
};

export const getCountryById = (id: string | number) => {
  return axiosInstance.get(`/countries/${id}`);
};

export const getPublicWorkPermitHighlights = (countryId: string | number) => {
  return axiosInstance.get(`/work-permit-highlights/country/${countryId}`);
};

export const getPermitFeeTiers = (
  countryId: string | number,
  permitType: string
) => {
  return axiosInstance.get(
    `/countries/${countryId}/permit-fee-tiers/${permitType}`
  );
};

export const getWorkPermitDocumentRequirements = (countryId: number) => {
  return axiosInstance.get(
    `/work-permit-document-requirements/${countryId}`
  );
};

export const getWorkPermitCountryInformation = (
  countryId: number | string
) => {
  return axiosInstance.get(
    `/work-permit-country-information/${countryId}`
  );
};

export const createWorkPermitApplication = (data: FormData) => {
  return axiosInstance.post(
    "/work-permits/store",
    data,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );
};

// ============================================
// VISA SERVICE - PUBLIC
// ============================================

export const getVisaCategories = () => {
  return axiosInstance.get("/visa-categories");
};

export const getVisaPublicDocumentRequirements = (
  visaCategoryId: number | string
) => {
  return axiosInstance.get(
    `/visa-public-document-requirements/${visaCategoryId}`
  );
};

export const getVisaPublicInformation = (
  visaCategoryId: number | string
) => {
  return axiosInstance.get(
    `/visa-public-information/${visaCategoryId}`
  );
};

export const getVisaPublicPricingTiers = (
  visaCategoryId: number | string
) => {
  return axiosInstance.get(
    `/visa-public-pricing-tiers/${visaCategoryId}`
  );
};

export const storeVisaApplication = (data: FormData) => {
  return axiosInstance.post("/visa-applications/store", data,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );
};


// ======================================================
// INSURANCE PUBLIC APIs
// ======================================================

export const getInsurancePlans = () => {
  return axiosInstance.get(
    "/insurance-plans"
  );
};

export const getInsurancePlanById = (
  id: number | string
) => {
  return axiosInstance.get(
    `/insurance-plans/show/${id}`
  );
};

export const getInsurancePricingTiersByPlan = (
  insurancePlanId: number | string
) => {
  return axiosInstance.get(
    `/insurance-pricing-tiers/plan/${insurancePlanId}`
  );
};

export const getInsurancePricingTierById = (
  id: number | string
) => {
  return axiosInstance.get(
    `/insurance-pricing-tiers/show/${id}`
  );
};

export const getInsuranceDocumentRequirementsByPlan = (
  insurancePlanId: number | string
) => {
  return axiosInstance.get(
    `/insurance-document-requirements/plan/${insurancePlanId}`
  );
};

export const getInsuranceDocumentRequirementById = (
  id: number | string
) => {
  return axiosInstance.get(
    `/insurance-document-requirements/show/${id}`
  );
};

export const getInsuranceInformationByPlan = (
  insurancePlanId: number | string
) => {
  return axiosInstance.get(
    `/insurance-information/plan/${insurancePlanId}`
  );
};

export const getInsuranceInformationById = (
  id: number | string
) => {
  return axiosInstance.get(
    `/insurance-information/show/${id}`
  );
};

export const getInsuranceDynamicFieldsByPlan = (
  insurancePlanId: number | string
) => {
  return axiosInstance.get(
    `/insurance-dynamic-fields/plan/${insurancePlanId}`
  );
};

export const createInsuranceApplication = (formData: FormData) => {
  return axiosInstance.post("/insurance-applications/store", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};

// HOTEL SERVICE
export const getHotels = () => {
  return axiosInstance.get("/hotels");
};

export const getHotelById = (id: number | string) => {
  return axiosInstance.get(`/hotels/show/${id}`);
};

export const createHotelBooking = (data: any) => {
  return axiosInstance.post("/hotel-bookings/store", data);
};




// DASHBAORD APIS 
export const getMyPackageBookings = () => {
  return axiosInstance.get("/bookings/my/PACKAGE");
};

export const getMyVehicleBookings = () => {
  return axiosInstance.get("/bookings/my/VEHICLE");
};

export const getMyHeliBookings = () => {
  return axiosInstance.get("/bookings/my/HELI");
};

export const getMyVisaApplications = () => {
  return axiosInstance.get("/visa-applications");
};

export const getMyInsuranceApplications = () => {
  return axiosInstance.get("/insurance-applications");
};

export const getMyWorkPermitApplications = () => {
  return axiosInstance.get("/work-permits/myApplications");
};

export const getMyHotelBookings = () => {
  return axiosInstance.get("/hotel-bookings");
};


// DASHBOARD DETAIL APIS
export const getMyBookingById = (id: number | string) => {
  return axiosInstance.get(`/bookings/show/${id}`);
};
export const getMyVisaApplicationById = (id: number | string) => {
  return axiosInstance.get(`/visa-applications/show/${id}`);
};
export const getMyInsuranceApplicationById = (id: number | string) => {
  return axiosInstance.get(`/insurance-applications/show/${id}`);
};
export const getMyWorkPermitApplicationById = (id: number | string) => {
  return axiosInstance.get(`/work-permits/${id}`);
};
export const getMyHotelBookingById = (id: number | string) => {
  return axiosInstance.get(`/hotel-bookings/show/${id}`);
};

// DOCUMENTATION
export const getAllDocuments = () => {
  return axiosInstance.get("/documents");
};

export const getDocumentById = (id: string | number) => {
  return axiosInstance.get(`/documents/${id}`);
};


export const getTravelGuides = () => {
  return axiosInstance.get("/travel-guides");
};

export const getTravelGuideById = (id: number | string) => {
  return axiosInstance.get(`/travel-guides/${id}`);
};

// ==========================================
// GALLERIES
// ==========================================
export const getGalleries = (page: number = 1) => {
  return axiosInstance.get("/galleries", {
    params: { page },
  });
};

export const getGalleryById = (id: number | string) => {
  return axiosInstance.get(`/galleries/${id}`);
};

// ==========================================
// BLOGS
// ==========================================
export interface BlogQueryParams {
  page?: number;
  category_id?: number | string;
  search?: string;
  is_latest_news?: boolean | string;
}

export const getBlogs = (params?: number | BlogQueryParams) => {
  const queryParams = typeof params === "number" ? { page: params } : params;
  return axiosInstance.get("/blogs", {
    params: queryParams,
  });
};

export const getBlogById = (id: number | string) => {
  return axiosInstance.get(`/blogs/${id}`);
};

// ==========================================
// PAGES & DASHBOARD IMAGE
// Route::get('/pages/name/{name}', [PageController::class, 'getByName']);
// (Used for fetching page background images e.g. dashboard)
// ==========================================
export const getPageByName = (name: string) => {
  return axiosInstance.get(`/pages/name/${name}`);
};

export const getDashboardPageImage = () => {
  return axiosInstance.get("/pages/name/dashboard");
};

export const getPages = (page: number = 1, perPage: number = 100) => {
  return axiosInstance
    .get("/pages", {
      params: { page, per_page: perPage },
    })
    .catch(() => {
      const rootUrl = getBackendRootUrl();
      return axios.get(`${rootUrl}/api/pages`, {
        params: { page, per_page: perPage },
      });
    });
};

export const getPageById = (id: number | string) => {
  return axiosInstance.get(`/pages/${id}`);
};

// ==========================================
// PAGE TESTIMONIALS (CMS Managed)
// Route: /page-testimonials/page/{page_name}
// e.g. /page-testimonials/page/TOURS
// ==========================================
export const getPageTestimonials = (pageName: string) => {
  return axiosInstance
    .get(`/page-testimonials/page/${pageName}`)
    .catch(() => {
      const rootUrl = getBackendRootUrl();
      return axios.get(`${rootUrl}/api/page-testimonials/page/${pageName}`);
    });
};

// ==========================================
// SERVER-SIDE AI ASSISTANT INDEX
// ==========================================
export const getAssistantIndex = (refresh = false) => {
  return axiosInstance.get("/assistant/index", {
    params: refresh ? { refresh: 1 } : undefined,
  });
};





