/**
 * Images and GIFs embedded in Reddit comments (rendered as
 * <figure class="rte-media"> inside the comment body).
 */

const REDDIT_MEDIA_HOST = /(^|\.)redd\.it$/;

/** The comment's own body, excluding nested replies. */
export const getCommentBody = (comment: Element): Element | null =>
  comment.querySelector(':scope > [slot="comment"]');

/**
 * Turn a preview.redd.it URL into its i.redd.it original. Preview paths are
 * either `<id>.<ext>` or `<slug>-v0-<id>.<ext>`.
 */
export const toOriginalRedditMediaUrl = (raw: string): string => {
  try {
    const url = new URL(raw);
    if (url.hostname !== "preview.redd.it") return raw;
    const file = url.pathname.split("/").pop() ?? "";
    const id = file.includes("-v0-") ? file.split("-v0-").pop()! : file;
    if (!/^[a-z0-9]+\.[a-z0-9]+$/i.test(id)) return raw;
    return `https://i.redd.it/${id}`;
  } catch {
    return raw;
  }
};

/** Full-size media URLs in a comment body (deduped, in order). */
export const getCommentMediaUrls = (comment: Element): string[] => {
  const body = getCommentBody(comment);
  if (!body) return [];

  const urls: string[] = [];
  const push = (candidate: string | null | undefined) => {
    if (!candidate) return;
    try {
      if (!REDDIT_MEDIA_HOST.test(new URL(candidate).hostname)) return;
    } catch {
      return;
    }
    const url = toOriginalRedditMediaUrl(candidate);
    if (!urls.includes(url)) urls.push(url);
  };

  body.querySelectorAll("figure").forEach((figure) => {
    const link = figure.querySelector<HTMLAnchorElement>("a[href]");
    const img = figure.querySelector<HTMLImageElement>("img");
    push(link?.href || img?.src);
  });

  // GIFs can render outside a <figure> (e.g. as a plain <img>).
  body.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    if (!img.closest("figure")) push(img.src);
  });

  return urls;
};
