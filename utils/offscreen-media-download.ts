import {
  DownloadImageOptions,
  DownloadVideoOptions,
  isBackgroundMessage,
} from "@/types";
import { OFFSCREEN_DOCUMENT_PATH } from "@/utils/constants";
import { waitForDownload } from "@/utils/download-and-release";

declare const self: ServiceWorkerGlobalScope;

const pendingDownloads = new Map<
  string,
  { resolve: () => void; reject: (err: any) => void }
>();

async function hasOffscreenDocument() {
  const contexts = await browser.runtime?.getContexts({
    contextTypes: [browser.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [browser.runtime.getURL(OFFSCREEN_DOCUMENT_PATH)],
  });

  if (contexts != null) {
    return contexts.length > 0;
  } else {
    const matchedClients = await self.clients.matchAll();
    return matchedClients.some((client) =>
      client.url.includes(browser.runtime.id)
    );
  }
}

// Downloads whose blob: URLs live in the offscreen document. Blobs there are
// never revoked individually, so once nothing is in flight we close the
// document, which frees every blob (and any ffmpeg instance) at once.
let activeOffscreenDownloads = 0;

function trackOffscreenDownloads(downloadIds: number[]) {
  activeOffscreenDownloads += downloadIds.length;
  for (const id of downloadIds) {
    waitForDownload(id).then(() => {
      activeOffscreenDownloads -= 1;
      void closeOffscreenIfIdle();
    });
  }
}

async function closeOffscreenIfIdle() {
  if (activeOffscreenDownloads > 0 || pendingDownloads.size > 0) return;
  try {
    const exists = await hasOffscreenDocument();
    // Re-check: a new download may have started while we were awaiting.
    if (exists && activeOffscreenDownloads === 0 && pendingDownloads.size === 0) {
      await browser.offscreen.closeDocument();
    }
  } catch (error) {
    console.warn("Failed to close offscreen document", error);
  }
}

export async function createOffscreenDocument() {
  if (await hasOffscreenDocument()) {
    return;
  }

  await browser.offscreen.createDocument({
    url: browser.runtime.getURL(OFFSCREEN_DOCUMENT_PATH),
    reasons: [browser.offscreen.Reason.WORKERS],
    justification: "FFmpeg",
  });
}

export const offscreenDownloadVideo = async (
  options: Omit<DownloadVideoOptions, "offscreen">
) => {
  if (!browser.offscreen) {
    return;
  }
  // Register before creating the document so closeOffscreenIfIdle sees it.
  const downloadId = crypto.randomUUID();
  const downloadComplete = new Promise<void>((resolve, reject) => {
    pendingDownloads.set(downloadId, { resolve, reject });
  });

  await createOffscreenDocument();

  await browser.runtime.sendMessage({
    type: OFFSCREEN_KEYS.DOWNLOAD_VIDEO,
    target: MESSAGE_TARGET.OFFSCREEN,
    data: options,
    downloadId,
  });

  await downloadComplete;
};

export const offscreenDownloadGalleryImages = async (
  options: Omit<DownloadImageOptions, "offscreen">
) => {
  if (!browser.offscreen) {
    return;
  }

  // Register before creating the document so closeOffscreenIfIdle sees it.
  const downloadId = crypto.randomUUID();
  const downloadComplete = new Promise<void>((resolve, reject) => {
    pendingDownloads.set(downloadId, { resolve, reject });
  });

  await createOffscreenDocument();

  await browser.runtime.sendMessage({
    type: OFFSCREEN_KEYS.DOWNLOAD_IMAGE,
    target: MESSAGE_TARGET.OFFSCREEN,
    data: options,
    downloadId,
  });

  await downloadComplete;
};

export async function handleOffscreenMessages(message: any) {
  if (!isBackgroundMessage(message)) {
    return;
  }

  const { downloadId } = message;

  try {
    switch (message.type) {
      case OFFSCREEN_KEYS.DOWNLOAD_VIDEO: {
        const video = message.data as { url?: string; filename?: string; error?: string };
        if (!video?.url) {
          throw new Error(video?.error || "No video file produced");
        }
        const id = await browser.downloads.download({
          url: video.url,
          filename: video.filename,
          saveAs: false,
        });
        trackOffscreenDownloads([id]);
        break;
      }
      case OFFSCREEN_KEYS.DOWNLOAD_IMAGE: {
        const items = message.data as
          | { url: string; filename: string }[]
          | { error?: string };
        if (!Array.isArray(items)) {
          throw new Error(items?.error || "No image files produced");
        }
        const ids = await Promise.all(
          items.map((item) =>
            browser.downloads.download({
              url: item.url,
              filename: item.filename,
              saveAs: false,
            })
          )
        );
        trackOffscreenDownloads(ids);
        break;
      }
      default:
        console.warn(
          `Unexpected message received: '${JSON.stringify(message)}'.`
        );
        return;
    }

    if (downloadId) {
      pendingDownloads.get(downloadId)?.resolve();
      pendingDownloads.delete(downloadId);
    }
  } catch (error) {
    if (downloadId) {
      pendingDownloads.get(downloadId)?.reject(error);
      pendingDownloads.delete(downloadId);
    } else {
      throw error;
    }
  }
}
