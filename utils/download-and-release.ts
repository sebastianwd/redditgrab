import { logger } from "./logger";

// Safety net so a download that never reports a final state can't pin memory
// (or a pending promise) forever.
const DOWNLOAD_SETTLE_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Resolve once a download reaches a final state (complete or interrupted).
 */
export function waitForDownload(downloadId: number): Promise<void> {
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const done = () => {
      browser.downloads.onChanged.removeListener(listener);
      if (timer) clearTimeout(timer);
      resolve();
    };

    const listener = (delta: Browser.downloads.DownloadDelta) => {
      if (delta.id !== downloadId) return;
      const state = delta.state?.current;
      if (state === "complete" || state === "interrupted") done();
    };

    browser.downloads.onChanged.addListener(listener);
    timer = setTimeout(done, DOWNLOAD_SETTLE_TIMEOUT_MS);

    // The download may have finished before the listener was attached.
    browser.downloads
      .search({ id: downloadId })
      .then(([item]) => {
        if (!item || item.state !== "in_progress") done();
      })
      .catch(() => {});
  });
}

/**
 * Start a download and, for blob: URLs created in this context, revoke the
 * object URL once the browser is done reading it. Without this every
 * downloaded file stayed in memory until the extension was restarted.
 */
export async function downloadAndRelease(
  options: Browser.downloads.DownloadOptions,
): Promise<number> {
  const downloadId = await browser.downloads.download(options);
  if (options.url.startsWith("blob:")) {
    waitForDownload(downloadId).then(() => {
      URL.revokeObjectURL(options.url);
      logger.log("Released blob for download", downloadId);
    });
  }
  return downloadId;
}
