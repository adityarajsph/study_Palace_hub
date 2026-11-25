export type PlaybackPlayer = { playVideo(): void; pauseVideo(): void; getPlayerState(): number; destroy(): void; addEventListener(name: string, listener: (event: { data: number }) => void): void; removeEventListener(name: string, listener: (event: { data: number }) => void): void };

/** Instance identity, not a video URL, determines which player owns playback. */
export function createPlaybackCoordinator() {
  const players = new Set<PlaybackPlayer>();
  return {
    register(player: PlaybackPlayer) { players.add(player); return () => players.delete(player); },
    playing(player: PlaybackPlayer) {
      if (!players.has(player)) return;
      for (const other of players) {
        if (other !== player && [1, 3].includes(other.getPlayerState())) other.pauseVideo();
      }
    },
  };
}

type YouTubeAPI = { Player: new (frame: HTMLIFrameElement, options: { events: { onReady(event: { target: PlaybackPlayer }): void; onStateChange(event: { target: PlaybackPlayer; data: number }): void } }) => PlaybackPlayer };
type Runtime = { api?: Promise<YouTubeAPI>; coordinator: ReturnType<typeof createPlaybackCoordinator>; players: WeakMap<HTMLIFrameElement, PlaybackPlayer> };
type VideoWindow = Window & { YT?: YouTubeAPI; sphVideoPlayback?: Runtime };
export function playbackRuntime() {
  const win = window as VideoWindow;
  return win.sphVideoPlayback ??= { coordinator: createPlaybackCoordinator(), players: new WeakMap() };
}

/** One browser-owned loader; leaves any other readiness callback intact. */
export function loadYouTubeAPI(): Promise<YouTubeAPI> {
  const win = window as VideoWindow;
  const runtime = playbackRuntime();
  if (win.YT?.Player) return Promise.resolve(win.YT);
  return runtime.api ??= new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
    const fresh = !script;
    script ??= document.createElement("script");
    const timer = window.setInterval(() => {
      if (win.YT?.Player) { cleanup(); resolve(win.YT); }
    }, 50);
    const timeout = window.setTimeout(() => fail(), 20000);
    function cleanup() { clearInterval(timer); clearTimeout(timeout); script?.removeEventListener("error", fail); }
    function fail() { cleanup(); runtime.api = undefined; script?.remove(); reject(new Error("YouTube player API could not be loaded")); }
    script.addEventListener("error", fail, { once: true });
    if (fresh) { script.src = "https://www.youtube.com/iframe_api"; script.async = true; document.head.append(script); }
  });
}

export function pauseYouTubeFrame(frame: HTMLIFrameElement | null) {
  if (frame) playbackRuntime().players.get(frame)?.pauseVideo();
}

/** Same as tapping the video surface: pauses a playing/buffering player, otherwise plays it. Call only from a user gesture. */
export function toggleYouTubeFrame(frame: HTMLIFrameElement | null) {
  const player = frame ? playbackRuntime().players.get(frame) : undefined;
  if (!player) return;
  if ([1, 3].includes(player.getPlayerState())) player.pauseVideo();
  else player.playVideo();
}
