import type { MediaContentType } from "@/types";

/** True on a user's page or its tabs, but not on a post opened from it. */
const isUserPage = (): boolean =>
  /^\/(user|u)\/(?!.*\/comments\/)/.test(window.location.pathname);

/**
 * User pages can show a post as a thumbnail only. Returns its media type, read
 * from the post's attributes, or null when there is nothing to download.
 */
export const getThumbnailMediaType = (
  post: Element,
): MediaContentType | null => {
  if (!isUserPage()) return null;
  switch (post.getAttribute("post-type")) {
    case "image":
    case "gif":
      return "single-image";
    case "gallery":
      return "multiple-images";
    case "video":
      return "video";
  }
  const isRedGifs = post.getAttribute("content-href")?.includes("redgifs.com");
  return isRedGifs ? "video" : null;
};
