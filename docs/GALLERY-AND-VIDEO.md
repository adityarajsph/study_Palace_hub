# Gallery and video

[Documentation index](README.md)

Gallery albums use separate draft/published snapshots and optimistic versions. Save Draft does not change the public album; publication validates the saved draft and preserves former slug redirects. Archived albums must be restored before edits. Permanent deletion removes owned snapshots/references while preserving shared Media Library files, categories and Events. See [workflow](../lib/cms/gallery/workflow.ts).

In the Album Header choose Image background and a photo independently from the album cover. The first visible header with a selected background photograph extends behind the floating Navbar and carries the breadcrumb over it; non-image styles keep their own row. See [renderer](../components/gallery/AlbumRenderer.tsx). Existing screenshots/results under work/gallery-header-background are historical evidence, not a current browser run.

[CoordinatedVideoFrame](../components/ui/CoordinatedVideoFrame.tsx) adds enablejsapi and origin, waits for iframe load, creates a player, registers onReady, and notifies the coordinator on PLAYING. [Shared runtime](../lib/video-playback.ts) caches one loader promise per browser, polls API readiness, times out after twenty seconds and permits retry after failure. Instance identity allows repeated video URLs. Starting a registered player pauses other playing/buffering players. Cleanup unregisters, removes the frame mapping and schedules destroy without further detached-frame commands.

The frame specifies a cross-origin referrer policy to avoid YouTube error 153 in admin previews. It does not itself implement click-to-load: callers control mounting and iframe attributes. Carousel/mobile tap targets, duplicate React keys and controls need caller-level/browser review. Detached-player cleanup has a source mitigation; real mobile playback and current duplicate-key status remain NOT VERIFIED. Browser-blocked telemetry alone does not establish failed playback.
