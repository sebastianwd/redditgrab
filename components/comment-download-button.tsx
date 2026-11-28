import { useState } from "react";
import {
  folderDestination as folderDestinationStorage,
  useGalleryFolders as useGalleryFoldersStorage,
  addTitleToImages as addTitleToImagesStorage,
} from "@/utils/storage";
import { sendMessage } from "webext-bridge/content-script";
import { Button } from "@/components/ui/button";
import { getPostTitle, processFolderDestination } from "@/utils/post-utils";
import { getSubredditNameFromContainer } from "@/utils/scraping-utils";
import { getCommentMediaUrls } from "@/utils/comment-media";

const CommentDownloadButton = ({ comment }: { comment: Element }) => {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloading) return;
    setIsDownloading(true);

    try {
      const urls = getCommentMediaUrls(comment);
      if (urls.length === 0) return;

      const postElement = document.querySelector("shreddit-post");
      const subredditName = getSubredditNameFromContainer(
        postElement ?? comment,
      );
      const postTitle = postElement ? getPostTitle(postElement) : undefined;
      const commentAuthor = comment.getAttribute("author") || undefined;

      const folderDestination = processFolderDestination(
        await folderDestinationStorage.getValue(),
        postElement,
        subredditName,
        undefined,
        commentAuthor,
        postTitle,
      );

      const response = await sendMessage(
        "DOWNLOAD_REQUEST",
        {
          timestamp: Date.now(),
          mediaContentType: urls.length > 1 ? "multiple-images" : "single-image",
          urls,
          folderDestination,
          subredditName,
          useGalleryFolders: await useGalleryFoldersStorage.getValue(),
          addTitleToImages: await addTitleToImagesStorage.getValue(),
          addTitleToVideos: false,
          postTitle,
        },
        "background",
      );

      if (response?.success === false) {
        console.error("Comment download failed:", response);
      }
    } catch (error) {
      console.error("Failed to download comment media:", error);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <Button
      onClick={handleDownload}
      size="sm"
      variant="secondary"
      disabled={isDownloading}
      className="rounded-4xl relative cursor-pointer text-xs"
    >
      {isDownloading ? "Downloading..." : "Download"}
    </Button>
  );
};

export default CommentDownloadButton;
