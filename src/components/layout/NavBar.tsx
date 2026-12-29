import React, { useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  MessageCircle,
  LogIn,
  LogOut,
  User,
  ChevronDown,
  LayoutDashboard,
  ChevronRight,
  Menu,
  X,
  Mail,
  Phone,
  Facebook,
  Instagram,
  Youtube,
  Linkedin,
} from "lucide-react";
import { TikTokIcon, WhatsAppIcon, WHATSAPP_TEAMS, buildWhatsAppLink } from "./TopBar";
import { useAuth } from "../../context/AuthContext";

interface NavBarProps {
  onOpenInquiry?: () => void;
}

/* ─── Self-contained User Dropdown ───────────────────────────────────────────
   Defined OUTSIDE NavBar so each rendered instance (desktop/tablet) has its
   own isolated ref and open-state — fixing the shared-ref/mousedown race.
──────────────────────────────────────────────────────────────────────────── */
interface UserDropdownProps {
  displayName: string;
  userEmail: string;
  onDashboard: () => void;
  onSignOut: () => void;
}

const UserDropdown: React.FC<UserDropdownProps> = ({
  displayName,
  userEmail,
  onDashboard,
  onSignOut,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="relative z-[400]" ref={ref}>
      {/* Trigger button */}
      <button
        type="button"
        id="navbar-user-menu-btn"
        onMouseDown={(e) => { e.stopPropagation(); setOpen((p) => !p); }}
        className={`bg-white/10 hover:bg-white/20 border border-white/25 active:scale-95 text-white font-medium text-[11px] sm:text-[11.5px] rounded-full pl-1.5 pr-3 py-1 flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-sm ${open ? "ring-2 ring-[#FF4FA3]/50 bg-white/20" : ""}`}
        aria-expanded={open}
        aria-haspopup="true"
        title={`Account: ${displayName}`}
      >
        <span className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#FF2A75] to-[#8B2CFF] flex items-center justify-center text-white shrink-0 shadow-xs">
          <User size={12} className="text-white" />
        </span>
        <span className="font-semibold text-white max-w-[160px] sm:max-w-[190px] truncate">
          Namaste, {displayName}
        </span>
        <ChevronDown
          size={12}
          className={`text-purple-200 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* Dropdown panel */}
      {open && (
        <div
          id="navbar-user-dropdown"
          className="absolute right-[-100px] md:right-[-120px] lg:right-[-160px] top-[calc(100%+10px)] w-[272px] bg-white rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.35)] border border-slate-100 p-2 z-[999] animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Arrow */}
          <div className="absolute -top-1.5 left-10 md:left-10 lg:left-[42px] w-3 h-3 bg-white border-t border-l border-slate-200 rotate-45" />

          {/* Profile card */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#FF2A75] to-[#8B2CFF] flex items-center justify-center text-white shrink-0 shadow-sm">
              <User size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-slate-900 truncate leading-tight">{displayName}</p>
              <p className="text-[10.5px] text-slate-500 font-medium truncate mt-0.5">{userEmail}</p>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200 mt-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Active Account
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="p-1 mt-1 space-y-1">
            {/* Dashboard */}
            <button
              type="button"
              id="nav-dropdown-dashboard-btn"
              onClick={() => { onDashboard(); setOpen(false); }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-purple-50/80 transition-colors group cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-purple-100/70 text-[#8B2CFF] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-xs">
                <LayoutDashboard size={15} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-black text-slate-800 group-hover:text-[#8B2CFF] transition-colors">Dashboard</p>
                <p className="text-[10px] text-slate-400 font-medium">Manage bookings &amp; profile</p>
              </div>
              <ChevronRight size={13} className="text-slate-300 group-hover:text-[#8B2CFF] group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            {/* Log Out */}
            <button
              type="button"
              id="nav-dropdown-logout-btn"
              onClick={() => { onSignOut(); setOpen(false); }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-red-50/80 transition-colors group cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-red-100/70 text-red-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-xs">
                <LogOut size={15} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-black text-red-600 group-hover:text-red-700 transition-colors">Log Out</p>
                <p className="text-[10px] text-red-400/80 font-medium">Sign out of your session</p>
              </div>
              <ChevronRight size={13} className="text-red-200 group-hover:text-red-500 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────── */

const NavBar: React.FC<NavBarProps> = ({ onOpenInquiry }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileWhatsappOpen, setMobileWhatsappOpen] = useState(false);
  const mobileWhatsappRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (mobileWhatsappRef.current && !mobileWhatsappRef.current.contains(e.target as Node)) {
        setMobileWhatsappOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);
  // userDropdownOpen and dropdownRef removed — now owned by <UserDropdown>
  const location = useLocation();
  const navigate = useNavigate();

  const { isLoggedIn, user, logout } = useAuth();

  const displayName = (() => {
    if (user?.name && user.name !== "Traveler") return user.name;
    const name = localStorage.getItem("name") || "";
    if (name) return name;
    const firstName = localStorage.getItem("firstName") || "";
    const lastName = localStorage.getItem("lastName") || "";
    if (firstName || lastName) return `${firstName} ${lastName}`.trim();
    return user?.name || "Aniket Mandal";
  })();

  const userEmail = user?.email || localStorage.getItem("email") || "aniket@gmail.com";

  const handleSignOut = () => {
    logout();
    window.location.replace("/login");
  };

  const handleDashboardNav = () => {
    navigate("/dashboard");
  };

  const navLinks = [
    { name: "Home", path: "/" },
    { name: "About", path: "/about" },
    { name: "Services", path: "/service" },
    { name: "Packages", path: "/packages" },
    { name: "Blog", path: "/blog" },
    { name: "Gallery", path: "/gallery" },
    { name: "Travel Guide", path: "/travel-guide" },
  ];

  const isActive = (path: string) => {
    if (path === "/" && location.pathname === "/") return true;
    if (path === "/service") {
      return location.pathname === "/service" || location.pathname === "/services";
    }
    if (path !== "/" && location.pathname.startsWith(path)) return true;
    return false;
  };

  const handleGetQuote = () => {
    if (onOpenInquiry) {
      onOpenInquiry();
    } else {
      const msg = encodeURIComponent(
        "Hello Trip Himalaya! I would like to get a free quote for travel/trekking packages."
      );
      window.open(`https://wa.me/9779851420882?text=${msg}`, "_blank", "noopener,noreferrer");
    }
  };


  return (
    <nav className="w-full bg-gradient-to-r from-[#2D1347] via-[#3B145C] to-[#2D1347] border-b border-white/10 text-white relative z-20">
      <div className="w-full pl-3 pr-2 sm:pr-4 lg:px-10">
        <div className="h-[52px] sm:h-[58px] flex items-center justify-between pl-[104px] min-[380px]:pl-[114px] sm:pl-[170px] md:pl-[182px] lg:pl-[194px]">

          {/* Mobile view brand — placeholder to maintain justify-between spacing */}
          <div className="md:hidden flex items-center">
            <span className="sr-only">Menu</span>
          </div>

          {/* Desktop Centered Navigation: Links & Actions */}
          <div className="hidden lg:flex items-center justify-center gap-1.5 xl:gap-4 2xl:gap-7 flex-1 font-semibold text-[13.5px] xl:text-[15px] 2xl:text-[16px] tracking-normal px-1 xl:px-2">
            {navLinks.map((item) => (
              <Link
                key={item.name}
                to={item.path}
                className={`relative transition-all duration-200 whitespace-nowrap px-2.5 xl:px-3.5 py-1.5 rounded-xl active:scale-95 ${
                  isActive(item.path)
                    ? "bg-white text-[#2D1347] font-bold shadow-md"
                    : "text-white/90 hover:text-[#FF4FA3] hover:bg-white/10"
                }`}
              >
                {item.name}
              </Link>
            ))}

            {/* Action Buttons: Get Quote & User Profile / Login */}
            <div className="flex items-center gap-2 xl:gap-4 2xl:gap-5 flex-shrink-0 pl-1">
              {/* Get Quote Pill */}
              <button
                onClick={handleGetQuote}
                className="bg-gradient-to-r from-[#FF4FA3] to-[#8B2CFF] hover:brightness-110 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-pink-500/30 active:scale-95 text-white font-semibold text-[12.5px] xl:text-[14px] rounded-full px-3.5 xl:px-5 py-1.5 xl:py-2 flex items-center gap-1.5 shadow-md shadow-pink-900/25 transition-all duration-200 cursor-pointer whitespace-nowrap"
              >
                <MessageCircle size={14} />
                <span>Get Quote</span>
              </button>

              {/* User Dropdown when logged in, or Login Pill when logged out */}
              {isLoggedIn ? (
                <UserDropdown
                  displayName={displayName}
                  userEmail={userEmail}
                  onDashboard={handleDashboardNav}
                  onSignOut={handleSignOut}
                />
              ) : (
                <button
                  id="nav-login-btn-desktop"
                  onClick={() => navigate("/login")}
                  className="bg-white/10 hover:bg-white/20 hover:border-[#FF4FA3]/60 hover:-translate-y-0.5 hover:shadow-md border border-white/25 active:scale-95 text-white font-medium text-[12.5px] xl:text-[14px] rounded-full px-3.5 xl:px-4.5 py-1.5 xl:py-2 flex items-center gap-1.5 transition-all duration-200 cursor-pointer whitespace-nowrap shadow-sm"
                >
                  <LogIn size={14} />
                  <span>Login</span>
                </button>
              )}
            </div>
          </div>

          {/* Tablet Action Buttons: Get Quote & User Profile / Login (md only, hidden on lg) */}
          <div className="hidden md:flex lg:hidden items-center gap-2.5 flex-shrink-0 ml-auto">
            {/* Get Quote Pill */}
            <button
              onClick={handleGetQuote}
              className="bg-gradient-to-r from-[#FF4FA3] to-[#8B2CFF] hover:brightness-110 active:scale-95 text-white font-semibold text-[11px] sm:text-[11.5px] rounded-full px-3.5 sm:px-4 py-1.5 sm:py-2 flex items-center gap-1.5 shadow-md shadow-pink-900/25 transition-all cursor-pointer whitespace-nowrap"
            >
              <MessageCircle size={13.5} />
              <span>Get Quote</span>
            </button>

            {/* User Dropdown when logged in, or Login Pill when logged out */}
            {isLoggedIn ? (
              <UserDropdown
                displayName={displayName}
                userEmail={userEmail}
                onDashboard={handleDashboardNav}
                onSignOut={handleSignOut}
              />
            ) : (
              <button
                id="nav-login-btn-tablet"
                onClick={() => navigate("/login")}
                className="bg-white/10 hover:bg-white/20 border border-white/25 active:scale-95 text-white font-medium text-[11px] sm:text-[11.5px] rounded-full px-3 sm:px-3.5 py-1.5 sm:py-2 flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-sm"
              >
                <LogIn size={13.5} />
                <span>Login</span>
              </button>
            )}
          </div>

          {/* Mobile Action buttons & Hamburger toggle */}
          <div ref={mobileWhatsappRef} className="md:hidden flex items-center gap-1 min-[380px]:gap-1.5 relative">
            <button
              type="button"
              onClick={() => setMobileWhatsappOpen((prev) => !prev)}
              aria-expanded={mobileWhatsappOpen}
              aria-label="Open WhatsApp team selector"
              className="bg-white/10 hover:bg-white/20 border border-emerald-400/40 text-white text-[9.5px] min-[380px]:text-[10px] font-bold rounded-full px-2 min-[380px]:px-2.5 py-1 flex items-center gap-1 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <WhatsAppIcon size={11} className="text-[#25D366] flex-shrink-0" />
              <span>WhatsApp</span>
              <ChevronDown
                size={9}
                className={`transition-transform duration-200 ${mobileWhatsappOpen ? "rotate-180" : ""}`}
              />
            </button>

            {mobileWhatsappOpen && (
              <div className="absolute right-0 top-full mt-2 w-[calc(100vw-1.5rem)] max-w-[290px] min-[400px]:w-[270px] min-[400px]:max-w-[calc(100vw-8.5rem)] bg-white text-gray-800 rounded-2xl shadow-2xl border border-gray-100 z-50 overflow-hidden">
                <div className="px-3 py-2 border-b border-gray-100 bg-gradient-to-r from-emerald-50/70 via-green-50/30 to-white sticky top-0 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <WhatsAppIcon size={13} className="text-[#25D366] flex-shrink-0" />
                    <p className="text-[9.5px] uppercase tracking-wider font-bold text-gray-500 truncate">
                      Chat with our team
                    </p>
                  </div>
                  <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-100/70 border border-emerald-200/80 px-1.5 py-0.5 rounded-full flex-shrink-0">
                    {WHATSAPP_TEAMS.length} Teams
                  </span>
                </div>
                <div
                  className="overflow-y-auto divide-y divide-gray-50"
                  style={{ maxHeight: "228px" }}
                >
                  {WHATSAPP_TEAMS.map((team, index) => {
                    const IconComp = team.icon;
                    return (
                      <a
                        key={index}
                        href={buildWhatsAppLink(team.phone, team.message)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center gap-2.5 px-3 py-2 hover:bg-emerald-50/40 transition-colors"
                        onClick={() => setMobileWhatsappOpen(false)}
                      >
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 shadow-sm transition-transform group-hover:scale-105"
                          style={{ backgroundColor: team.bgColor }}
                        >
                          <IconComp size={14} color={team.iconColor} strokeWidth={2.5} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-[10.5px] text-gray-800 truncate leading-tight group-hover:text-emerald-700 transition-colors">
                            {team.label}
                          </p>
                          <p className="text-[9px] text-gray-500 truncate mt-0.5 select-all">
                            {team.email}
                          </p>
                        </div>
                        <div className="ml-auto flex items-center gap-1 bg-emerald-50 group-hover:bg-[#25D366] text-emerald-700 group-hover:text-white border border-emerald-200/80 group-hover:border-[#25D366] px-2 py-0.5 rounded-full text-[9px] font-bold transition-all flex-shrink-0 shadow-xs">
                          <WhatsAppIcon size={9} className="text-[#25D366] group-hover:text-white transition-colors" />
                          <span>Chat</span>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              onClick={handleGetQuote}
              className="bg-gradient-to-r from-[#FF4FA3] to-[#8B2CFF] text-white text-[9.5px] min-[380px]:text-[10px] font-bold rounded-full px-2 min-[380px]:px-2.5 py-1 flex items-center gap-1 shadow-sm whitespace-nowrap"
            >
              <MessageCircle size={11} />
              <span>Quote</span>
            </button>

            <button
              onClick={() => {
                setMobileWhatsappOpen(false);
                setMobileOpen(!mobileOpen);
              }}
              aria-label="Toggle navigation menu"
              className="text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>

        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileOpen && (
        <div className="md:hidden bg-gradient-to-b from-[#2D1347] to-[#1E0B33] border-t border-purple-800/80 px-4 py-4 space-y-3 animate-in slide-in-from-top-4 duration-200 shadow-2xl">
          {/* Links list */}
          <div className="space-y-1">
            {navLinks.map((item) => (
              <Link
                key={item.name}
                to={item.path}
                onClick={() => setMobileOpen(false)}
                className={`block px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${isActive(item.path)
                  ? "bg-white/10 text-[#FF4FA3] font-bold"
                  : "text-white/90 hover:bg-white/5 hover:text-[#FF4FA3]"
                  }`}
              >
                {item.name}
              </Link>
            ))}
          </div>

          {/* Actions in mobile drawer */}
          <div className="pt-3 border-t border-white/10 space-y-2.5">

            {isLoggedIn ? (
              <div className="space-y-2">
                {/* User card in mobile drawer */}
                <div className="bg-white/10 rounded-2xl p-3 border border-white/15 flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#FF2A75] to-[#8B2CFF] flex items-center justify-center text-white shrink-0 shadow-sm">
                    <User size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black text-white truncate">{displayName}</p>
                    <p className="text-[10px] text-purple-200/70 truncate">{userEmail}</p>
                  </div>
                </div>

                {/* Dashboard button */}
                <button
                  type="button"
                  id="mobile-drawer-dashboard-btn"
                  onClick={() => {
                    navigate("/dashboard");
                    setMobileOpen(false);
                  }}
                  className="w-full bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-sm rounded-2xl py-2.5 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <LayoutDashboard size={16} className="text-[#FF4FA3]" />
                  <span>Dashboard</span>
                </button>

                {/* Log Out button */}
                <button
                  type="button"
                  id="mobile-drawer-logout-btn"
                  onClick={() => {
                    handleSignOut();
                    setMobileOpen(false);
                  }}
                  className="w-full bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-300 font-semibold text-sm rounded-2xl py-2.5 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <LogOut size={16} />
                  <span>Log Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                id="mobile-drawer-login-btn"
                onClick={() => {
                  navigate("/login");
                  setMobileOpen(false);
                }}
                className="w-full bg-white/10 border border-white/20 text-white font-semibold text-sm rounded-2xl py-2.5 flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <LogIn size={16} />
                <span>Login to Account</span>
              </button>
            )}

            <button
              onClick={() => {
                handleGetQuote();
                setMobileOpen(false);
              }}
              className="w-full bg-gradient-to-r from-[#FF4FA3] to-[#8B2CFF] text-white font-bold text-sm rounded-2xl py-3 flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <MessageCircle size={16} />
              <span>Get Free Quote</span>
            </button>
          </div>

          {/* Contacts in mobile drawer */}
          <div className="pt-3 border-t border-white/10 flex flex-col gap-2 text-xs text-white/80">
            <a href="mailto:triphimalayatt@gmail.com" className="flex items-center gap-2 hover:text-[#FF4FA3]">
              <Mail size={14} className="text-[#FF4FA3]" />
              <span>triphimalayatt@gmail.com</span>
            </a>
            <div className="flex items-center gap-2 flex-wrap">
              <Phone size={14} className="text-[#FF4FA3]" />
              <a href="tel:01-5922697" className="hover:text-[#FF4FA3]">Tel: 01-5922697</a>
              <span className="text-white/40">|</span>
              <a href="tel:+977-9851420882" className="hover:text-[#FF4FA3]">Phone: +977-9851420882</a>
            </div>
          </div>

          {/* Socials */}
          <div className="pt-2 flex items-center gap-4 text-gray-300">
            <a href="https://www.facebook.com/profile.php?id=61567928307209" target="_blank" rel="noreferrer" aria-label="Facebook" className="hover:text-blue-400">
              <Facebook size={16} />
            </a>
            <a href="https://www.instagram.com/triphimalayatt" target="_blank" rel="noreferrer" aria-label="Instagram" className="hover:text-pink-400">
              <Instagram size={16} />
            </a>
            <a href="https://www.tiktok.com/@triphimalaya" target="_blank" rel="noreferrer" aria-label="TikTok" className="hover:text-white">
              <TikTokIcon size={16} />
            </a>
            <a href="https://www.youtube.com/@triphimalaya" target="_blank" rel="noreferrer" aria-label="YouTube" className="hover:text-red-500">
              <Youtube size={17} />
            </a>
            <a href="https://www.linkedin.com/company/trip-himalaya-tours-and-travels/" target="_blank" rel="noreferrer" aria-label="LinkedIn" className="hover:text-blue-400">
              <Linkedin size={16} />
            </a>
          </div>
        </div>
      )}
    </nav>
  );
};

export default NavBar;
