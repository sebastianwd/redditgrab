import { MediaContentType } from "@/types";

export const getDownloadUrlsFromContainer = async (
  mediaContainer: Element,
  mediaContentType: MediaContentType,
) => {
  let urls: string[] = [];

  const redGifsUrl = getRedGifsUrl(mediaContainer);
  if (redGifsUrl) {
    urls = [redGifsUrl];
    return urls;
  }

  switch (mediaContentType) {
    case "multiple-images":
      urls = await getGalleryImageUrls(mediaContainer);
      break;
    case "single-image":
      const imageUrl = getSingleImageUrl(mediaContainer);
      if (imageUrl) {
        urls = [imageUrl];
      }
      break;
    case "video":
      const videoUrl = await getVideoUrl(mediaContainer);
      if (videoUrl) {
        urls = [videoUrl];
      }
      break;
  }

  return urls;
};

export function getSubredditNameFromContainer(container: Element): string {
  try {
    // shreddit-post exposes the subreddit as attributes. Reddit's markup for
    // the subreddit link changes often (it broke and every download landed in
    // "unknown"), so prefer the attributes and fall back to DOM/URL.
    const post =
      container.closest("shreddit-post") ??
      container.querySelector("shreddit-post");
    const attrName =
      post?.getAttribute("subreddit-name") ||
      post?.getAttribute("subreddit-prefixed-name");
    if (attrName?.trim()) {
      return attrName.trim().replace(/^r\//, "");
    }

    const subredditAnchor = container.querySelector(
      'a[data-testid="subreddit-name"]',
    );

    logger.log("subredditAnchor", subredditAnchor);
    if (subredditAnchor) {
      const span = subredditAnchor.querySelector(":scope > span");
      if (span && span.textContent) {
        const subredditName = span.textContent.trim();
        return subredditName.replace(/^r\//, "");
      }
    }

    const currentUrl = window.location.href;
    const subredditMatch = currentUrl.match(/\/r\/([^\/]+)/);
    if (subredditMatch) {
      logger.log("Extracted subreddit from URL:", subredditMatch[1]);
      return subredditMatch[1];
    }

    logger.warn(
      "Could not determine subreddit name, falling back to 'unknown'",
    );
    return "unknown";
  } catch (error) {
    console.error("Failed to get subreddit name from container:", error);
    return "unknown";
  }
}
