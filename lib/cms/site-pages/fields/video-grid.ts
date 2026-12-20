import type { HomeField } from "@/lib/cms/homepage-fields";
import { size, VIDEO_THUMBNAIL_MAX_EDGE } from "@/lib/cms/image-guidance";

const YOUTUBE_HINT = "Paste a youtube.com/watch?v=…, youtu.be/…, /embed/… or /shorts/… link (a bare video ID also works). The video plays when the visitor clicks Play. Empty = \"Video unavailable\".";

/** Editable fields of components/videos/VideoGrid.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "featuredTitle", label: "Featured video — title", kind: "text" },
  { key: "featuredChannel", label: "Featured video — channel name", kind: "text" },
  { key: "featuredYoutubeUrl", label: "Featured video — YouTube URL", kind: "youtube", hint: YOUTUBE_HINT },
  { key: "featuredThumbnail", label: "Featured video — thumbnail", kind: "image", hint: "Leave empty to use the YouTube thumbnail. Alt text is the video title.", size: size(1920, 840, VIDEO_THUMBNAIL_MAX_EDGE), usage: "video-thumbnail" },
  { key: "featuredArchived", label: "Hide the featured video", kind: "boolean" },
  { key: "watchOnLabel", label: "\"Watch on\" label (before the YouTube logo)", kind: "text" },
  {
    key: "videos",
    label: "Grid videos",
    kind: "rows",
    itemLabel: "Video",
    titleKey: "title",
    hint: "14 videos on the first page, 15 per page after that.",
    fields: [
      { key: "title", label: "Title", kind: "text" },
      { key: "channel", label: "Channel name", kind: "text" },
      { key: "youtubeUrl", label: "YouTube URL", kind: "youtube", hint: YOUTUBE_HINT },
      { key: "thumbnail", label: "Thumbnail", kind: "image", hint: "Leave empty to use the YouTube thumbnail. Alt text is the video title.", size: size(1114, 627, VIDEO_THUMBNAIL_MAX_EDGE), usage: "video-thumbnail" },
      { key: "archived", label: "Archived (hidden)", kind: "boolean", hint: "Archived videos are not shown." },
    ],
  },
];
