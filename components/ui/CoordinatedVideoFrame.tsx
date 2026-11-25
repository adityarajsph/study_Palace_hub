"use client";

import { useEffect, useRef, type ComponentProps, type Ref } from "react";
import { loadYouTubeAPI, playbackRuntime, type PlaybackPlayer } from "@/lib/video-playback";

type Props = ComponentProps<"iframe">;
function PlayerFrame({ src, ref: forwardedRef, ...props }: Props) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  useEffect(() => {
    const element = frame.current;
    if (!element || !src) return;
    const url = new URL(src, window.location.origin);
    if (!["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"].includes(url.hostname)) return;
    url.searchParams.set("enablejsapi", "1");
    url.searchParams.set("origin", window.location.origin);
    let disposed = false;
    let player: PlaybackPlayer | undefined;
    let unregister: (() => void) | undefined;
    const runtime = playbackRuntime();
    // The player is created once the frame has finished loading its augmented src. Creating it while
    // the frame is still navigating makes YouTube's widget post into a blank document (origin-mismatch
    // warnings) and API calls before onReady have nothing to talk to yet.
    const start = () => {
      if (disposed || player) return;
      void loadYouTubeAPI().then((api) => {
        if (disposed || player) return;
        player = new api.Player(element, { events: {
          onReady: ({ target }) => {
            if (disposed) return;
            runtime.players.set(element, target);
            unregister = runtime.coordinator.register(target);
            if (target.getPlayerState() === 1) runtime.coordinator.playing(target);
          },
          onStateChange: ({ target, data }) => { if (!disposed && data === 1) runtime.coordinator.playing(target); },
        } });
      }).catch((error: unknown) => console.warn("Video playback coordination unavailable", error));
    };
    // The player is created once the frame has finished loading its augmented src. Creating it while
    // the frame is still navigating makes YouTube's widget post into a blank document (origin-mismatch
    // warnings) and API calls before onReady have nothing to talk to yet. Strict Mode's second effect
    // re-attaches the listener; the load event then constructs exactly one player.
    element.addEventListener("load", start, { once: true });
    if (element.src !== url.href) element.src = url.href;
    return () => {
      disposed = true;
      element.removeEventListener("load", start);
      unregister?.();
      runtime.players.delete(element);
      // React has already (or is about to) detach the frame: any API call now would only produce
      // "The YouTube player is not attached to the DOM", so destroy it without further commands.
      // The video stops with its frame; destroying also clears YouTube's own listeners.
      // Strict Mode's initial cleanup precedes API initialization, hence the optional chaining.
      queueMicrotask(() => player?.destroy());
    };
  }, [src]);
  function assign(element: HTMLIFrameElement | null) {
    frame.current = element;
    const ref = forwardedRef as Ref<HTMLIFrameElement> | undefined;
    if (typeof ref === "function") ref(element);
    else if (ref) ref.current = element;
  }
  // A frame without its own policy sends the origin to YouTube; admin pages (Referrer-Policy: same-origin) would
  // otherwise send no Referer, which YouTube rejects with error 153.
  return <iframe referrerPolicy="strict-origin-when-cross-origin" {...props} src={src} ref={assign} />;
}

/** Keeps each URL lifecycle separate, while preserving the original iframe layout and attributes. */
export default function CoordinatedVideoFrame(props: Props) {
  return <PlayerFrame key={props.src} {...props} />;
}
