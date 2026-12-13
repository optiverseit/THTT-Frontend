import DOMPurify from "dompurify";

const SAFE_IFRAME_HOSTS = new Set([
  "www.youtube.com",
  "youtube.com",
  "www.youtube-nocookie.com",
  "player.vimeo.com",
]);

let hooksRegistered = false;

const ensureHooks = () => {
  if (hooksRegistered) return;
  hooksRegistered = true;

  DOMPurify.addHook("uponSanitizeElement", (node, data) => {
    if (data.tagName === "iframe" && node instanceof Element) {
      const src = node.getAttribute("src") || "";
      try {
        const parsed = new URL(src);
        if (parsed.protocol !== "https:" || !SAFE_IFRAME_HOSTS.has(parsed.hostname)) {
          node.parentNode?.removeChild(node);
        }
      } catch {
        node.parentNode?.removeChild(node);
      }
    }
  });
};

/**
 * Sanitizes CMS / API HTML strings before rendering via dangerouslySetInnerHTML.
 * Preserves rich formatting and safe YouTube/Vimeo embeds while stripping scripts & event handlers.
 */
export const sanitizeHtml = (html?: string | null): string => {
  if (!html) return "";
  ensureHooks();
  return DOMPurify.sanitize(String(html), {
    ADD_TAGS: ["iframe"],
    ADD_ATTR: ["allow", "allowfullscreen", "frameborder", "scrolling", "target", "rel"],
  });
};
