import type { VideoPost } from "../assets/data/types";
import {
  getBackendRootUrl,
  isLocalEnvironment,
  isVercelEnvironment,
} from "../config/env";
import { slugify } from "./slugUtils";

/**
 * Returns true on localhost and Vercel (Render API) where mock fallback is allowed,
 * and false on the live production website (Live API) so mock data is never shown.
 */
export function allowBlogMockFallback(): boolean {
  return isLocalEnvironment() || isVercelEnvironment();
}

const DEFAULT_BLOG_THUMBNAIL =
  "https://images.unsplash.com/photo-1544735745-b81216c7ad8f?auto=format&fit=crop&q=80&w=1200";

const VIDEO_VIEWS_STORAGE_KEY = "thtt_video_views_v1";

function readViewsMap(): Record<string, number> {
  try {
    if (typeof window === "undefined" || !window.localStorage) return {};
    const raw = window.localStorage.getItem(VIDEO_VIEWS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeViewsMap(map: Record<string, number>): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(VIDEO_VIEWS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function parseInitialViews(initialViews?: string | number): number | null {
  if (typeof initialViews === "number" && Number.isFinite(initialViews) && initialViews >= 0) {
    return Math.floor(initialViews);
  }
  if (typeof initialViews === "string") {
    const trimmed = initialViews.trim().toUpperCase();
    if (!trimmed || trimmed === "NEW") return null;
    if (trimmed.endsWith("K")) {
      const num = parseFloat(trimmed.slice(0, -1));
      if (!isNaN(num)) return Math.round(num * 1000);
    }
    const num = Number(trimmed.replace(/,/g, ""));
    if (!isNaN(num) && num >= 0) return Math.floor(num);
  }
  return null;
}

/**
 * Returns the persisted view count for a video, initializing new videos
 * with a random starting count between 1,000 and 1,500 views.
 */
export function getVideoViewCount(
  videoId: string | number,
  initialViews?: string | number
): number {
  const key = String(videoId);
  const map = readViewsMap();
  if (typeof map[key] === "number" && Number.isFinite(map[key])) {
    return map[key];
  }
  const parsed = parseInitialViews(initialViews);
  const startingCount =
    parsed !== null ? parsed : 1000 + Math.floor(Math.random() * 501);
  map[key] = startingCount;
  writeViewsMap(map);
  return startingCount;
}

/**
 * Increments a video's persisted view count by 1 and returns the updated count.
 */
export function incrementVideoViewCount(
  videoId: string | number,
  initialViews?: string | number
): number {
  const key = String(videoId);
  const current = getVideoViewCount(key, initialViews);
  const next = current + 1;
  const map = readViewsMap();
  map[key] = next;
  writeViewsMap(map);
  return next;
}

/**
 * Formats a numeric view count for display (e.g. 1,247).
 */
export function formatViewCount(count: number): string {
  return count.toLocaleString("en-US");
}

/**
 * Extracts an array of blog records from paginated or flat API responses.
 */
export function extractBlogsList(res: any): any[] {
  if (Array.isArray(res?.data?.data?.data)) return res.data.data.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

/**
 * Returns true if a CMS blog record represents a video blog.
 */
export function isVideoBlog(blog: any): boolean {
  if (!blog) return false;
  const blogType = String(blog.blog_type || "").trim().toUpperCase();
  if (blogType === "VIDEO") return true;
  if (!blogType && Boolean(blog.video || blog.video_url)) return true;
  return false;
}

/**
 * Resolves a relative backend media path into a full URL.
 */
export function resolveMediaUrl(url?: string | null): string {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  const root = getBackendRootUrl();
  return `${root}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

/**
 * Checks whether a URL points to YouTube.
 */
export function isYouTubeUrl(url?: string | null): boolean {
  if (!url) return false;
  return /(?:youtu\.be\/|youtube(?:-nocookie)?\.com)/i.test(url);
}

/**
 * Formats an API date string for display on blog and vlog cards.
 */
export function formatBlogDate(dateStr?: string): string {
  if (!dateStr) return "Recent";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

/**
 * Maps a CMS blog API record (blog_type === "VIDEO") into the VideoPost shape.
 */
export function mapApiBlogToVideoPost(b: any): VideoPost {
  const cleanSlug =
    b.slug && !/^\d+$/.test(String(b.slug).trim()) ? b.slug : "";
  const finalSlug = cleanSlug || slugify(b.title) || String(b.id);
  const rawVideo = b.video || b.video_url || b.videoUrl || "";
  const rawImage = b.image || b.thumbnail || "";
  const rawDuration = b.duration || (b.read_time ? `${b.read_time} min` : "Video");
  const viewCount = getVideoViewCount(String(b.id), b.views);

  return {
    id: String(b.id),
    title: b.title || "Untitled Video",
    slug: finalSlug,
    videoUrl: resolveMediaUrl(rawVideo),
    thumbnail: resolveMediaUrl(rawImage) || DEFAULT_BLOG_THUMBNAIL,
    category: b.category?.name || b.category || "Trekking",
    duration: String(rawDuration),
    views: formatViewCount(viewCount),
    date: formatBlogDate(b.created_at || b.date),
    description:
      b.excerpt ||
      (b.content
        ? String(b.content).replace(/<[^>]+>/g, " ").trim().slice(0, 140) + "..."
        : "Watch this travel video from Trip Himalaya."),
    content: b.content || "",
    author: b.author_name || b.author || "Adventure Desk",
  };
}
