import { useTheme } from '@/components/shared/theme';
import { Card } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { addEventStream, createStreamAudio, isDirectVideoId, MAX_EVENT_STREAMS, type StreamChoice } from './multiEventWatchModel';
import { loadMultiEventYouTube, type MultiPlayer } from './multiEventYouTube';

type StreamAudio = ReturnType<typeof createStreamAudio>;
type Status = 'idle' | 'loading' | 'ready' | 'playing' | 'blocked' | 'error';

export default function MultiEventWatch({ candidates, year, loading, failed }: {
  candidates: StreamChoice[];
  year: number;
  loading: boolean;
  failed: boolean;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const [choices, setChoices] = useState<StreamChoice[]>([]);
  const [query, search] = useState('');
  const [audible, setAudible] = useState<string | null>(null);
  const audio = useMemo(createStreamAudio, []);
  const full = choices.length >= MAX_EVENT_STREAMS;
  const suggestions = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/);
    return candidates.filter((candidate) =>
      !choices.some((selected) => selected.code === candidate.code || selected.videoId === candidate.videoId) &&
      terms.every((term) => `${candidate.name} ${candidate.code} ${candidate.locality}`.toLowerCase().includes(term)),
    ).slice(0, 6);
  }, [candidates, choices, query]);
  useEffect(() => {
    const pauseHidden = () => {
      if (document.visibilityState === 'hidden') audio.pauseAll();
    };
    document.addEventListener('visibilitychange', pauseHidden);
    return () => document.removeEventListener('visibilitychange', pauseHidden);
  }, [audio]);

  return (
    <View style={styles.workspace}>
      <Card style={styles.chooser}>
        <View style={styles.bar}>
          <Text style={[t.font.h3, { color: t.c.text }]}>Multi-stream</Text>
          <Text style={[t.font.small, { color: t.c.textMuted }]}>{choices.length}/{MAX_EVENT_STREAMS} streams · {year} season</Text>
        </View>
        <Text style={[t.font.small, { color: t.c.textMuted }]}>Add official broadcasts, then load and play each one. Only one stream can use audio at a time.</Text>
        {!full && (
          <>
            <TextInput value={query} onChangeText={search} accessibilityLabel="Search events with official broadcasts"
              placeholder="Search events with broadcasts" placeholderTextColor={t.c.textMuted} autoCorrect={false}
              style={[styles.input, t.font.small, { borderColor: t.c.border, backgroundColor: t.c.field, color: t.c.text }]} />
            {suggestions.length > 0 ? suggestions.map((suggestion) => (
              <Pressable accessibilityRole="button" accessibilityLabel={`Add stream for ${suggestion.name}`}
                key={suggestion.code} onPress={() => { setChoices((current) => addEventStream(current, suggestion)); search(''); }}
                style={({ pressed }) => [styles.suggestion, { borderColor: t.c.border, backgroundColor: pressed ? t.c.surfaceHover : t.c.bgSubtle }]}>
                <Text style={[t.font.small, { color: t.c.text, flex: 1 }]}>{suggestion.name} · {suggestion.code}</Text>
                <Feather name="plus" size={16} color={t.c.accentText} />
              </Pressable>
            )) : (
              <Text accessibilityLiveRegion="polite" style={[t.font.small, { color: t.c.textMuted }]}>
                {loading ? 'Loading events…' : failed ? 'The event list couldn’t load. Return to single-event watch to retry.'
                  : query.trim() ? 'No matches with an available official broadcast.' : 'No other official broadcasts are listed for this season.'}
              </Text>
            )}
          </>
        )}
      </Card>
      {choices.length > 0 && (
        <View style={[styles.grid, width >= 950 && styles.wideGrid]}>
          {choices.map((choice) => (
            <View key={choice.code} style={[styles.tileColumn, width >= 950 && styles.wideTile]}>
              <StreamTile choice={choice} audio={audio} audible={audible === choice.code}
                onAudio={() => setAudible(audio.select(choice.code))}
                onInactive={() => setAudible((current) => current === choice.code ? null : current)}
                onRemove={() => {
                  setAudible((current) => current === choice.code ? null : current);
                  setChoices((current) => current.filter((item) => item.code !== choice.code));
                }} />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function StreamTile({ choice, audio, audible, onAudio, onInactive, onRemove }: {
  choice: StreamChoice; audio: StreamAudio; audible: boolean;
  onAudio(): void; onInactive(): void; onRemove(): void;
}) {
  const t = useTheme();
  const [status, setStatus] = useState<Status>('idle');
  const [load, setLoad] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const current = useRef<MultiPlayer | null>(null);
  const inactive = useRef(onInactive);
  inactive.current = onInactive;
  const { videoId, code, name } = choice;
  useEffect(() => {
    const target = host.current;
    if (!load || !target || !isDirectVideoId(videoId)) return;
    let disposed = false;
    let broken = false;
    let player: MultiPlayer | undefined;
    let unregister: (() => void) | undefined;
    const iframe = document.createElement('iframe');
    const location = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
    location.search = new URLSearchParams({
      enablejsapi: '1', origin: window.location.origin, autoplay: '0', controls: '0', disablekb: '1', playsinline: '1',
    }).toString();
    iframe.src = location.href;
    iframe.title = `${name} official broadcast on YouTube`;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.sandbox.add('allow-scripts', 'allow-same-origin', 'allow-presentation');
    iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    iframe.allowFullscreen = true;
    Object.assign(iframe.style, { position: 'absolute', inset: '0', display: 'block', width: '100%', height: '100%', border: '0' });
    target.appendChild(iframe);

    const release = () => {
      unregister?.();
      unregister = undefined;
      current.current = null;
      player?.destroy();
      player = undefined;
      iframe.remove();
    };
    const fail = () => {
      if (disposed || broken) return;
      broken = true;
      window.clearTimeout(timeout);
      release();
      inactive.current();
      setStatus('error');
    };
    const timeout = window.setTimeout(fail, 10_000);
    void loadMultiEventYouTube().then((youtube) => {
      if (disposed || broken) return;
      player = new youtube.Player(iframe, { events: {
        onReady: ({ target: ready }) => {
          if (disposed || broken) return;
          window.clearTimeout(timeout);
          unregister = audio.register(code, ready);
          current.current = ready;
          setStatus('ready');
        },
        onStateChange: ({ data }) => {
          if (disposed || broken || !current.current) return;
          if (data === 1) {
            audio.reaffirm(code);
            setStatus('playing');
          }
          else if (data === 0 || data === 2 || data === 5) setStatus('ready');
        },
        onError: fail,
        onAutoplayBlocked: () => { if (!disposed && !broken) setStatus('blocked'); },
      } });
      if (broken) { player.destroy(); player = undefined; }
    }).catch(fail);
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      release();
    };
  }, [audio, code, load, name, videoId]);

  const controllable = status === 'ready' || status === 'playing' || status === 'blocked';
  return (
    <Card style={styles.tile}>
      <View style={styles.bar}>
        <View style={styles.name}>
          <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{name}</Text>
          <Text style={[t.font.small, { color: t.c.textMuted }]}>{code} · Official broadcast</Text>
        </View>
        <TileButton label="Remove" accessibilityLabel={`Remove stream for ${name}`} onPress={onRemove} />
      </View>
      {load > 0 && status !== 'error' && <div ref={host} style={playerStyle} />}
      {status === 'loading' && <Text accessibilityLiveRegion="polite" style={[t.font.small, { color: t.c.textMuted }]}>Loading YouTube player…</Text>}
      {status === 'error' && <Text accessibilityRole="alert" style={[t.font.small, { color: t.c.textMuted }]}>This broadcast couldn’t play here. Watch it on YouTube or retry.</Text>}
      {status === 'blocked' && <Text accessibilityLiveRegion="polite" style={[t.font.small, { color: t.c.textMuted }]}>Playback was blocked by the browser. Press Play again or open YouTube.</Text>}
      <View style={styles.controls}>
        {(status === 'idle' || status === 'error') && <TileButton
          label={status === 'error' ? 'Retry player' : 'Load player'}
          accessibilityLabel={`Load player for ${name}`}
          onPress={() => { setStatus('loading'); setLoad((previous) => previous + 1); }} />}
        {controllable && (
          <>
            <TileButton label={status === 'playing' ? 'Pause' : 'Play'}
              accessibilityLabel={`${status === 'playing' ? 'Pause' : 'Play'} ${name}`}
              onPress={() => status === 'playing' ? current.current?.pauseVideo() : current.current?.playVideo()} />
            {(status === 'playing' || audible) && (
              <TileButton label={audible ? 'Mute' : 'Use audio'} accessibilityLabel={`${audible ? 'Mute' : 'Use audio for'} ${name}`}
                selected={audible} onPress={onAudio} />
            )}
          </>
        )}
        <TileButton label="YouTube ↗" accessibilityLabel={`Watch ${name} on YouTube`}
          onPress={() => { void Linking.openURL(`https://www.youtube.com/watch?v=${videoId}`).catch(() => {}); }} />
      </View>
    </Card>
  );
}

function TileButton({ label, accessibilityLabel, selected, onPress }: {
  label: string; accessibilityLabel: string; selected?: boolean; onPress(): void;
}) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? undefined : { selected }} onPress={onPress}
      style={({ pressed }) => [styles.button, {
        borderColor: selected ? t.c.accent : t.c.border,
        backgroundColor: selected ? t.c.accentSoft : pressed ? t.c.surfaceHover : t.c.bgSubtle,
      }]}>
      <Text style={[t.font.small, { color: t.c.accentText }]}>{label}</Text>
    </Pressable>
  );
}

const playerStyle: React.CSSProperties = { position: 'relative', width: '100%', minHeight: 200, aspectRatio: '16 / 9' };
const styles = StyleSheet.create({
  workspace: { gap: 12 },
  chooser: { gap: 8 },
  bar: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10 },
  suggestion: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  grid: { gap: 10 },
  wideGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  tileColumn: { minWidth: 0, width: '100%' },
  wideTile: { width: '49%' },
  tile: { gap: 8, flex: 1 },
  name: { flex: 1, minWidth: 0, gap: 2 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  button: { minHeight: 44, justifyContent: 'center', borderRadius: 8, borderWidth: 1, paddingHorizontal: 10 },
});
