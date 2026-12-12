export const MAX_EVENT_STREAMS = 4;
export type StreamChoice = { code: string; name: string; locality: string; videoId: string };
export const isDirectVideoId = (value: string) => /^[A-Za-z0-9_-]{11}$/.test(value);

export function addEventStream(current: StreamChoice[], event: StreamChoice) {
  if (current.length >= MAX_EVENT_STREAMS || !isDirectVideoId(event.videoId) ||
      current.some((item) => item.code === event.code || item.videoId === event.videoId)) return current;
  return [...current, event];
}

export function replaceEventStream(current: StreamChoice[], oldCode: string, event: StreamChoice) {
  const index = current.findIndex((item) => item.code === oldCode);
  if (index < 0 || event.code === oldCode || !isDirectVideoId(event.videoId) ||
      current.some((item, i) => i !== index && (item.code === event.code || item.videoId === event.videoId))) return current;
  return current.map((item, i) => i === index ? event : item);
}

export type StreamAudioPlayer = { mute(): void; unMute(): void; pauseVideo(): void };

export function createStreamAudio() {
  const players = new Map<string, StreamAudioPlayer>();
  let selected: string | null = null;
  const apply = () => {
    // Always mute the previous source before enabling the new source.
    for (const [id, player] of players) if (id !== selected) player.mute();
    if (selected) players.get(selected)?.unMute();
  };
  return {
    register(id: string, player: StreamAudioPlayer) {
      player.mute();
      players.set(id, player);
      return () => {
        if (players.get(id) !== player) return;
        player.mute();
        players.delete(id);
        if (selected === id) selected = null;
      };
    },
    select(id: string | null) {
      selected = id && players.has(id) && selected !== id ? id : null;
      apply();
      return selected;
    },
    reaffirm(id: string) {
      if (selected !== id) players.get(id)?.mute();
    },
    pauseAll() {
      for (const player of players.values()) player.pauseVideo();
    },
  };
}
