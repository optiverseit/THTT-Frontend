import React, { useMemo, useState } from "react";
import { isYouTubeUrl, resolveMediaUrl } from "../../utils/blogMediaUtils";

interface YouTubePlayerProps {
  videoUrl: string;
  autoplay?: boolean;
  poster?: string;
}

/**
 * Converts any standard YouTube URL (watch?v=, youtu.be/, shorts/, or embed)
 * into a valid, secure YouTube-nocookie embed URL with optimal parameters.
 */
export const getYouTubeEmbedUrl = (url?: string, autoplay = false): string => {
  if (!url) return "";

  const regExp = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/;
  const match = url.match(regExp);

  if (match && match[1]) {
    const videoId = match[1];
    return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1${
      autoplay ? "&autoplay=1" : ""
    }`;
  }

  if (url.includes("youtube.com/embed/")) {
    const cleanUrl = url.replace("youtube.com/embed/", "youtube-nocookie.com/embed/");
    return autoplay && !cleanUrl.includes("autoplay=1")
      ? `${cleanUrl}${cleanUrl.includes("?") ? "&" : "?"}autoplay=1`
      : cleanUrl;
  }

  return url;
};

const YouTubePlayer: React.FC<YouTubePlayerProps> = ({
  videoUrl,
  autoplay = false,
  poster,
}) => {
  const [videoError, setVideoError] = useState(false);

  const isYT = useMemo(() => isYouTubeUrl(videoUrl), [videoUrl]);

  const resolvedUrl = useMemo(() => {
    if (!videoUrl) return "";
    return isYT
      ? getYouTubeEmbedUrl(videoUrl, autoplay)
      : resolveMediaUrl(videoUrl);
  }, [videoUrl, autoplay, isYT]);

  if (!resolvedUrl || videoError) {
    return (
      <div className="relative w-full aspect-video bg-gray-900 rounded-2xl flex items-center justify-center text-gray-400 text-sm font-semibold">
        Video preview currently unavailable
      </div>
    );
  }

  if (!isYT) {
    return (
      <div className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-2xl bg-black">
        <video
          key={resolvedUrl}
          src={resolvedUrl}
          poster={poster ? resolveMediaUrl(poster) : undefined}
          controls
          autoPlay={autoplay}
          playsInline
          preload="metadata"
          onError={() => setVideoError(true)}
          className="w-full h-full object-contain bg-black"
        >
          Your browser does not support HTML5 video playback.
        </video>
      </div>
    );
  }

  return (
    <div className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-2xl bg-black">
      <iframe
        className="w-full h-full"
        src={resolvedUrl}
        title="Video player"
        frameBorder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
};

export default YouTubePlayer;
