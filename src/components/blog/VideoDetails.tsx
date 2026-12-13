import React, { useEffect, useRef, useState } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { videoPosts } from "../../assets/data/mockData";
import type { VideoPost } from "../../assets/data/types";
import YouTubePlayer from "./YouTubePlayer";
import ShareModal from "../reusable/ShareModal";
import { shareToPlatform } from "../../utils/shareUtils";
import { getBlogById, getBlogs } from "../../api/BackendApi";
import {
  allowBlogMockFallback,
  extractBlogsList,
  formatViewCount,
  getVideoViewCount,
  incrementVideoViewCount,
  isVideoBlog,
  mapApiBlogToVideoPost,
} from "../../utils/blogMediaUtils";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Facebook,
  Share2,
  TrendingUp,
  Twitter,
  Video as VideoIcon,
} from "lucide-react";

const VideoDetails: React.FC = () => {
  const { videoId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const allowMock = allowBlogMockFallback();
  const passedVideo = (location.state as any)?.videoData as VideoPost | undefined;
  const mockMatch = allowMock
    ? videoPosts.find(
        (v) =>
          v.id.toLowerCase() === videoId?.toLowerCase() ||
          v.slug.toLowerCase() === videoId?.toLowerCase()
      )
    : undefined;

  const [video, setVideo] = useState<VideoPost | null>(
    passedVideo || mockMatch || null
  );
  const [relatedVideos, setRelatedVideos] = useState<VideoPost[]>(() =>
    allowMock
      ? videoPosts.filter((v) => v.id !== (passedVideo || mockMatch)?.id).slice(0, 3)
      : []
  );
  const [loading, setLoading] = useState<boolean>(!passedVideo && !mockMatch);
  const countedVideoIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!videoId) {
      setLoading(false);
      return;
    }

    window.scrollTo({ top: 0, behavior: "smooth" });

    let isMounted = true;
    const canFallbackMock = allowBlogMockFallback();
    const stateVideo = (location.state as any)?.videoData as VideoPost | undefined;
    const localMock = canFallbackMock
      ? videoPosts.find(
          (v) =>
            v.id.toLowerCase() === videoId.toLowerCase() ||
            v.slug.toLowerCase() === videoId.toLowerCase()
        )
      : undefined;

    const applyViewCount = (v: VideoPost): VideoPost => {
      if (countedVideoIdRef.current !== v.id) {
        countedVideoIdRef.current = v.id;
        const nextCount = incrementVideoViewCount(v.id, v.views);
        return { ...v, views: formatViewCount(nextCount) };
      }
      const current = getVideoViewCount(v.id, v.views);
      return { ...v, views: formatViewCount(current) };
    };

    if (stateVideo) {
      setVideo(applyViewCount(stateVideo));
      setLoading(false);
    } else if (localMock) {
      setVideo(applyViewCount(localMock));
      setLoading(false);
    } else {
      setLoading(true);
    }

    const fetchVideoData = async () => {
      try {
        const listRes = await getBlogs();
        const allApiVideos = extractBlogsList(listRes)
          .filter(isVideoBlog)
          .map(mapApiBlogToVideoPost);

        let matched = allApiVideos.find(
          (v) =>
            v.id.toLowerCase() === videoId.toLowerCase() ||
            v.slug.toLowerCase() === videoId.toLowerCase()
        );

        if (!matched && /^\d+$/.test(videoId)) {
          try {
            const singleRes = await getBlogById(videoId);
            const raw = singleRes?.data?.data?.blog || singleRes?.data?.data;
            if (raw && isVideoBlog(raw)) {
              matched = mapApiBlogToVideoPost(raw);
            }
          } catch {
            // ignore
          }
        }

        if (!isMounted) return;

        if (matched) {
          setVideo(applyViewCount(matched));
        }

        const currentId = (matched || stateVideo || localMock)?.id;
        const apiOthers = allApiVideos.filter((v) => v.id !== currentId);
        const mockOthers =
          allApiVideos.length === 0 && canFallbackMock
            ? videoPosts
                .filter(
                  (m) =>
                    m.id !== currentId &&
                    !apiOthers.some((a) => a.id === m.id || a.slug === m.slug)
                )
                .map((m) => ({
                  ...m,
                  views: formatViewCount(getVideoViewCount(m.id, m.views)),
                }))
            : [];
        setRelatedVideos([...apiOthers, ...mockOthers].slice(0, 3));
      } catch {
        // Keep mock/state fallback if API fails
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchVideoData();
    return () => {
      isMounted = false;
    };
  }, [videoId, location.state]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center py-20 px-4 bg-gray-950 text-center font-sans">
        <div className="w-12 h-12 border-4 border-white/20 border-t-[#E91E63] rounded-full animate-spin mb-4" />
        <p className="text-gray-300 font-bold text-sm">Loading video...</p>
      </div>
    );
  }

  if (!video) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center py-20 px-4 bg-gray-900 text-center font-sans">
        <div className="w-20 h-20 rounded-3xl bg-pink-500/10 text-pink-500 flex items-center justify-center mb-5 shadow-sm border border-pink-500/20">
          <VideoIcon size={38} />
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-white">
          Video Not Found
        </h2>
        <p className="text-gray-400 text-xs sm:text-sm mt-2 max-w-md leading-relaxed">
          The video you are looking for does not exist or has been removed.
        </p>
        <Link
          to="/blog?mode=video"
          className="mt-6 flex items-center gap-2 px-6 py-3 bg-[#E91E63] hover:bg-pink-600 text-white rounded-full font-bold text-xs uppercase tracking-wider shadow-md transition-all"
        >
          <ChevronLeft size={16} />
          Back to Vlogs
        </Link>
      </div>
    );
  }

  const initials = video.author
    .trim()
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .join("")
    .toUpperCase();

  const related = relatedVideos;

  return (
    <div className="font-sans">

      {/* ── HERO: Dark video player section ── */}
      <div className="bg-gray-950 px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-7xl mx-auto">
          {/* Back button */}
          <button
            onClick={() => navigate("/blog?mode=video")}
            className="flex items-center gap-2 mb-6 px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[10px] font-bold uppercase tracking-widest transition-colors cursor-pointer w-fit"
          >
            <ChevronLeft size={14} />
            Back to Vlogs
          </button>

          {/* Video Player — responsive 16:9 */}
          <YouTubePlayer videoUrl={video.videoUrl} poster={video.thumbnail} />
        </div>
      </div>

      {/* ── VIDEO META (White Background) ── */}
      <div className="bg-white px-4 sm:px-6 lg:px-8 pt-8 pb-2">
        <div className="max-w-7xl mx-auto">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold tracking-widest">
              <span className="px-4 py-1.5 rounded-full bg-[#E91E63] text-white text-[10px] uppercase">
                {video.category}
              </span>
              <span className="flex items-center gap-1.5 text-gray-600">
                <Clock size={13} className="text-[#E91E63]" />
                {video.duration}
              </span>
              <span className="flex items-center gap-1.5 text-gray-600">
                <Eye size={13} className="text-[#E91E63]" />
                {video.views} Views
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-[#2D1347] leading-tight max-w-4xl">
              {video.title}
            </h1>

            {/* Author + date */}
            <div className="flex items-center gap-6 mt-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E91E63] flex items-center justify-center text-white font-bold text-sm border-2 border-pink-200">
                  {initials}
                </div>
                <div>
                  <p className="text-[9px] text-[#E91E63] font-bold uppercase tracking-widest">
                    Uploaded By
                  </p>
                  <p className="text-sm font-bold text-[#2D1347]">
                    {video.author.toUpperCase()}
                  </p>
                </div>
              </div>
              <div className="w-px h-10 bg-gray-200" />
              <div>
                <p className="text-[9px] text-[#E91E63] font-bold uppercase tracking-widest">
                  Release Date
                </p>
                <p className="text-sm font-bold text-[#2D1347]">
                  {video.date.toUpperCase()}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── CONTENT SECTION ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">

          {/* Main Content */}
          <div className="md:col-span-2 space-y-6">
            {/* Action bar */}
            <div className="flex justify-end items-center border-b border-gray-200 pb-4">
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    shareToPlatform("facebook", {
                      title: `${video.title} | Trip Himalaya Video Journeys`,
                      text: video.description,
                      image: video.thumbnail,
                      url: typeof window !== "undefined" ? window.location.href : undefined,
                    })
                  }
                  title="Share on Facebook"
                  className="p-2.5 rounded-full bg-gray-100 hover:bg-[#1877F2] hover:text-white transition-all text-gray-600 cursor-pointer"
                >
                  <Facebook size={14} />
                </button>
                <button
                  onClick={() =>
                    shareToPlatform("twitter", {
                      title: `${video.title} | Trip Himalaya Video Journeys`,
                      text: video.description,
                      image: video.thumbnail,
                      url: typeof window !== "undefined" ? window.location.href : undefined,
                    })
                  }
                  title="Share on X"
                  className="p-2.5 rounded-full bg-gray-100 hover:bg-black hover:text-white transition-all text-gray-600 cursor-pointer"
                >
                  <Twitter size={14} />
                </button>
                <button
                  onClick={() => setIsShareModalOpen(true)}
                  title="More sharing options"
                  className="p-2.5 rounded-full bg-gray-100 hover:bg-[#E91E63] hover:text-white transition-all text-gray-600 cursor-pointer"
                >
                  <Share2 size={14} />
                </button>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-4">
              <h2 className="text-xl font-extrabold tracking-wide text-[#2D1347] uppercase">
                About This Journey
              </h2>
              <p className="text-[#2D1347] font-bold text-base italic leading-relaxed">
                {video.description}
              </p>
              {video.content && /<[^>]+>/.test(video.content) ? (
                <div
                  className="text-gray-600 leading-relaxed text-sm prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{
                    __html: video.content.replace(/&nbsp;|\u00A0/g, " "),
                  }}
                />
              ) : (
                <p className="text-gray-600 leading-relaxed whitespace-pre-line text-sm">
                  {video.content}
                </p>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {related.length > 0 && (
              <>
                <h3 className="font-bold flex items-center gap-2 text-[#2D1347] uppercase text-sm">
                  <TrendingUp size={16} className="text-[#E91E63]" />
                  More Visuals
                </h3>

                <div className="space-y-4">
                  {related.map((item) => (
                    <Link
                      key={item.id}
                      to={`/watch/${item.id}`}
                      state={{ videoData: item }}
                      className="flex gap-3 group cursor-pointer"
                    >
                      <div className="relative w-24 h-16 rounded-lg overflow-hidden flex-shrink-0">
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[8px] px-1 rounded font-bold">
                          {item.duration}
                        </span>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#E91E63] font-bold uppercase mb-0.5">
                          {item.category}
                        </p>
                        <p className="text-xs font-bold text-[#2D1347] line-clamp-2 group-hover:text-[#E91E63] transition-colors leading-snug">
                          {item.title}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </>
            )}

            {/* CTA card */}
            <div className="bg-[#E91E63] rounded-3xl py-10 px-8 text-white text-center">
              <h2 className="text-xl font-bold mb-2">Feel The Vibe?</h2>
              <p className="text-pink-100 mb-6 text-sm leading-relaxed">
                Stop watching and start living. Book your custom adventure
                today.
              </p>
              <button
                onClick={() => navigate("/packages")}
                className="w-full bg-white text-[#E91E63] px-6 py-3 rounded-full font-bold flex items-center justify-center gap-2 hover:bg-pink-50 transition-colors cursor-pointer text-xs uppercase tracking-wider"
              >
                Get Started
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Share Modal */}
      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        data={{
          title: `${video.title} | Trip Himalaya Video Journeys`,
          text: video.description || "Watch this breathtaking journey with Trip Himalaya Tours & Travel!",
          image: video.thumbnail,
          url: typeof window !== "undefined" ? window.location.href : undefined,
        }}
      />
    </div>
  );
};

export default VideoDetails;
