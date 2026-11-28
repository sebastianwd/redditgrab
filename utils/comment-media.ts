/**
 * Images and GIFs embedded in Reddit comments (rendered as
 * <figure class="rte-media"> inside the comment body).
 */

const REDDIT_MEDIA_HOST = /(^|\.)redd\.it$/;

/** First descendant matching `selector` that belongs to this comment, not a reply. */
const ownDescendant = (comment: Element, selector: string): Element | null =>
  Array.from(comment.querySelectorAll(selector)).find(
    (el) => el.closest("shreddit-comment") === comment,
  ) ?? null;

/** The comment's own body (nested inside <details>), excluding replies. */
export const getCommentBody = (comment: Element): Element | null =>
  ownDescendant(comment, '[slot="comment"]');

/** The comment's own action row (upvote/reply/share). */
export const getCommentActionRow = (comment: Element): Element | null =>
  ownDescendant(comment, "shreddit-comment-action-row");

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
