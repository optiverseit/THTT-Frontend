import React, { useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Plane,
  Map,
  Activity,
  Mountain,
  Bed,
  Shield,
  Heart,
  Car,
  Wind,
  FileText,
  FileCheck,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";

interface ServiceItem {
  id: string;
  name: string;
  slug: string;
  icon: LucideIcon;
}

const servicesList: ServiceItem[] = [
  { id: "1", name: "AIR TICKET", slug: "/service/air-ticket", icon: Plane },
  { id: "2", name: "TOURS", slug: "/service/tours", icon: Map },
  { id: "3", name: "ADVENTURE ACTIVITIES", slug: "/service/activities", icon: Activity },
  { id: "4", name: "TREKKING", slug: "/service/trekking", icon: Mountain },
  { id: "5", name: "HOTEL BOOKING", slug: "/service/hotel-booking", icon: Bed },
  { id: "6", name: "VISA SERVICES", slug: "/service/visa-services", icon: Shield },
  { id: "7", name: "TRAVEL INSURANCE", slug: "/service/travel-insurance", icon: Heart },
  { id: "8", name: "VEHICLE SERVICE", slug: "/service/vehicle_service_rental", icon: Car },
  { id: "9", name: "HELI SERVICES", slug: "/service/heli-services", icon: Wind },
  { id: "10", name: "ONLINE SHRAM", slug: "/work-permit", icon: FileText },
  { id: "11", name: "DOCUMENTATION", slug: "/documentation", icon: FileCheck },
];

const ServicesStrip: React.FC = () => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  const scroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const scrollAmount = 280;
      scrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  return (
    <div className="w-full">
      {/* Container aligned right beside the logo curve on desktop, and full-width below logo on mobile */}
      <div className="px-2.5 sm:px-0 sm:pl-[174px] md:pl-[186px] lg:pl-[200px] w-full pr-2.5 sm:pr-4 lg:pr-10">
        {/* Sleek dark-plum frosted strip with brand pink/violet accents */}
        <div
          className="relative flex items-center w-full bg-[#1B0930]/85 backdrop-blur-xl border border-white/20 rounded-full shadow-[0_8px_30px_rgba(27,9,48,0.45)] overflow-hidden p-1"
        >

          {/* Left Arrow Button */}
          <button
            type="button"
            onClick={() => scroll("left")}
            aria-label="Scroll services left"
            className="flex-shrink-0 w-7 h-7 rounded-full bg-white/15 hover:bg-gradient-to-r hover:from-[#FF4FA3] hover:to-[#8B2CFF] text-white flex items-center justify-center transition-all cursor-pointer z-10 mr-1.5 border border-white/25 hover:border-transparent shadow-sm"
          >
            <ChevronLeft size={14} />
          </button>

          {/* Scrollable Services List — flex-1 fills remaining space */}
          <div
            ref={scrollRef}
            className="flex items-center gap-1.5 overflow-x-auto scroll-smooth px-0.5 py-0.5 flex-1"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {servicesList.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.slug;
              return (
                <Link
                  key={item.id}
                  to={item.slug}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all duration-200 flex-shrink-0 group cursor-pointer ${
                    isActive
                      ? "bg-gradient-to-r from-[#FF4FA3] to-[#8B2CFF] border-transparent text-white shadow-md shadow-pink-900/30"
                      : "border-white/20 bg-white/10 hover:bg-gradient-to-r hover:from-[#FF4FA3] hover:to-[#8B2CFF] hover:border-transparent text-white/95 hover:text-white shadow-xs"
                  }`}
                >
                  <Icon
                    size={12.5}
                    className={`transition-colors flex-shrink-0 ${
                      isActive ? "text-white" : "text-[#FF4FA3] group-hover:text-white"
                    }`}
                  />
                  <span className="text-[10.5px] sm:text-[11px] font-bold tracking-wider uppercase whitespace-nowrap">
                    {item.name}
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Right Arrow Button */}
          <button
            type="button"
            onClick={() => scroll("right")}
            aria-label="Scroll services right"
            className="flex-shrink-0 w-7 h-7 rounded-full bg-white/15 hover:bg-gradient-to-r hover:from-[#FF4FA3] hover:to-[#8B2CFF] text-white flex items-center justify-center transition-all cursor-pointer z-10 ml-1.5 border border-white/25 hover:border-transparent shadow-sm"
          >
            <ChevronRight size={14} />
          </button>

        </div>
      </div>
    </div>
  );
};

export default ServicesStrip;
