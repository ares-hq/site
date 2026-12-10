// ARES reachability and independent Cloudflare provider notices.
import { usePageTitleContext } from '@/app/_layout';
import { Reveal, webTransition } from '@/components/shared/motion';
import { OracleStatusPanel } from '@/components/shared/OracleStatusPanel';
import { useTheme } from '@/components/shared/theme';
import { PageHeader } from '@/components/shared/ui';
import { advisoryView, aresOverall, probeAresSite, probeRemoteServices, providerViews, readCloudflare,
  recordAdvisory, sessionHistory, REFRESH_MS, STALE_MS, type AdvisoryState, type Health } from '@/components/shared/systemStatus';
import { Feather } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

type ServiceState = {
  name: string;
  url: string;
  blurb: string;
  health: Health;
  detail: string;
  responseMs: number | null;
  lastChecked: number | null;
  history: boolean[]; // most-recent last
  kind: 'site' | 'api' | 'studio';
};

const SERVICES = [
  { name:'ARES site', url:'https://ares-bot.com', blurb:'Verifies a known static file on this ARES website.', kind:'site' },
  { name:'ARES API', url:'https://api.ares-bot.com', blurb:'Checks one public team record from the active season.', kind:'api' },
  { name:'ARES Studio', url:'https://studio.ares-bot.com', blurb:'Checks the Studio sign-in gateway, not login or database health.', kind:'studio' },
] as const;
const CLOUDFLARE_URL='https://www.cloudflarestatus.com';
const MAX_HISTORY = 30;
const isWeb = Platform.OS === 'web';

const LABEL: Record<Health, string> = {
  checking: 'Checking…',
  operational: 'Operational',
  degraded: 'Degraded',
  down: 'Failed',
  unknown: 'Unavailable',
};

export default function SystemStatusScreen() {
  const t = useTheme();
  const { setPageTitleInfo } = usePageTitleContext();
  const { width } = useWindowDimensions();
  const twoCol = width > 640;
  const amber = t.isDark ? '#FBBF24' : '#D97706';

  const color = useCallback(
    (h: Health) =>
      h === 'operational'
        ? t.c.success
        : h === 'degraded'
          ? amber
          : h === 'down'
            ? t.c.danger
            : t.c.textFaint,
    [t, amber],
  );

  const [services, setServices] = useState<ServiceState[]>(() =>
    SERVICES.map((s) => ({
      kind: s.kind,
      name: s.name,
      url: s.url,
      blurb: s.blurb,
      health: 'checking',
      detail: '',
      responseMs: null,
      lastChecked: null,
      history: [],
    })),
  );
  const [busy, setBusy] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [advisory, setAdvisory] = useState<AdvisoryState>({result:null,checkedAt:null,lastSuccess:null});
  const advisoryRun = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => setPageTitleInfo({ customSuffix: 'System status' }), [setPageTitleInfo]);

  const refresh = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const run = ++advisoryRun.current;
    void readCloudflare().then((result)=>{
      if(run === advisoryRun.current) setAdvisory((previous)=>recordAdvisory(previous,result,Date.now()));
    });
    const origin = typeof window !== 'undefined' && isWeb ? window.location.origin : undefined;
    const [site, remote] = await Promise.all([probeAresSite(origin), probeRemoteServices(origin)]);
    const results = { site, ...remote };
    const now = Date.now();
    setServices((prev) =>
      prev.map((s) => {
        const hit = results[s.kind];
        const history = sessionHistory(s.history,hit.health,MAX_HISTORY);
        return { ...s, ...hit, lastChecked: now, history };
      }),
    );
    setUpdatedAt(now);
    setNow(now);
    setBusy(false);
    busyRef.current = false;
  }, []);

  useEffect(() => {
    refresh();
    const tick = setInterval(refresh, REFRESH_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const onVisible=()=>{ if(document.visibilityState==='visible') { setNow(Date.now()); void refresh(); } };
    if(isWeb && typeof document !== 'undefined') document.addEventListener('visibilitychange',onVisible);
    return () => {
      advisoryRun.current++;
      if(isWeb && typeof document !== 'undefined') document.removeEventListener('visibilitychange',onVisible);
      clearInterval(tick);
      clearInterval(clock);
    };
  }, [refresh]);

  const overall = aresOverall(services,now);
  const globalAdvisory = advisoryView(advisory,now);
  const providers = providerViews(advisory,now);
  const countdown = updatedAt ? Math.min(REFRESH_MS/1000,Math.max(0,Math.ceil((updatedAt + REFRESH_MS-now)/1000))) : REFRESH_MS/1000;

  const fmtMs = (ms: number | null) => (ms == null ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
  const uptime = (h: boolean[]) => (h.length ? Math.round((h.filter(Boolean).length / h.length) * 100) : null);
  const ago = (ts: number | null) => {
    if (!ts) return 'never';
    const s = Math.round((now - ts) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.round(s / 60)}m ago`;
    return `${Math.round(s / 3600)}h ago`;
  };

  return (
    <View style={styles.content}>
      <PageHeader
        title="System status"
        subtitle="ARES service checks and independent Cloudflare component status."
      />

      <Reveal>
        <View style={[styles.overall, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
          <View style={[styles.pulse, { backgroundColor: color(overall.health) }]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.overallText, { color: t.c.text }]}>{overall.label}</Text>
            <Text style={[styles.overallMeta, { color: t.c.textFaint }]}>
              {updatedAt ? `Updated ${ago(updatedAt)}` : 'Running first check…'} · next refresh in {countdown}s
            </Text>
          </View>
          <Pressable
            onPress={refresh}
            disabled={busy}
            style={[
              styles.refreshBtn,
              webTransition(),
              { borderColor: t.c.border, backgroundColor: t.c.surface, opacity: busy ? 0.5 : 1 },
              isWeb && ({ cursor: busy ? 'default' : 'pointer' } as any),
            ]}
          >
            <Feather name="refresh-cw" size={13} color={t.c.textMuted} />
            <Text style={[styles.refreshText, { color: t.c.textMuted }]}>{busy ? 'Checking' : 'Refresh'}</Text>
          </Pressable>
        </View>
      </Reveal>

      <OracleStatusPanel now={now} />

      <View style={styles.grid}>
        {services.map((s, i) => {
          const up = uptime(s.history);
          const stale = s.lastChecked !== null && now-s.lastChecked > STALE_MS;
          const health = stale ? 'unknown' : s.health;
          return (
            <Reveal
              key={s.name}
              delay={Math.min(i, 4) * 60}
              offset={22}
              style={[styles.gridItem, { width: twoCol ? '50%' : '100%' }]}
            >
              <View style={[styles.card, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Pressable
                      onPress={() => Linking.openURL(s.kind === 'site' && isWeb && typeof window !== 'undefined' ? window.location.origin : s.url)}
                      style={isWeb ? ({ cursor: 'pointer' } as any) : undefined}
                    >
                      <Text style={[styles.cardName, { color: t.c.text }]} numberOfLines={1}>
                        {s.name}
                        <Text style={{ color: t.c.textFaint }}>  ↗</Text>
                      </Text>
                    </Pressable>
                    <Text style={[styles.cardBlurb, { color: t.c.textFaint }]} numberOfLines={2}>
                      {s.blurb}
                    </Text>
                  </View>
                  <View style={[styles.badge, { borderColor: color(health), backgroundColor: t.c.bgSubtle }]}>
                    <View style={[styles.dot, { backgroundColor: color(health) }]} />
                    <Text style={[styles.badgeText, { color: color(health) }]}>{stale ? 'Stale' : s.kind === 'studio' && health === 'operational' ? 'Reachable' : LABEL[health]}</Text>
                  </View>
                </View>

                <View style={[styles.spark, { borderColor: t.c.hairline }]}>
                  {Array.from({ length: MAX_HISTORY }).map((_, idx) => {
                    const offset = idx - (MAX_HISTORY - s.history.length);
                    const v = offset >= 0 ? s.history[offset] : undefined;
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.sparkBar,
                          {
                            backgroundColor:
                              v === undefined ? t.c.hairline : v ? t.c.success : t.c.danger,
                          },
                        ]}
                      />
                    );
                  })}
                </View>

                <View style={styles.metrics}>
                  <Metric label="Check time" value={fmtMs(s.responseMs)} t={t} />
                  <Metric label="Passed (session)" value={up == null ? '—' : `${up}%`} t={t} />
                  <Metric label="Checked" value={ago(s.lastChecked)} t={t} />
                </View>

                {!!s.detail && s.health !== 'checking' && (
                  <Text style={[styles.detail, { color: s.health === 'operational' ? t.c.textFaint : color(health) }]}>
                    {stale ? 'Last result: '+s.detail : s.detail}
                  </Text>
                )}
              </View>
            </Reveal>
          );
        })}
      </View>

      <Reveal>
        <View style={[styles.card, styles.provider, { borderColor:t.c.border,backgroundColor:t.c.surface }]}>
          <View style={styles.cardTop}>
            <View style={{flex:1,minWidth:0}}>
              <Pressable accessibilityRole="link" onPress={()=>Linking.openURL(CLOUDFLARE_URL)}>
                <Text style={[styles.cardName,{color:t.c.text}]}>Cloudflare provider status <Text style={{color:t.c.textFaint}}>↗</Text></Text>
              </Pressable>
              <Text style={[styles.cardBlurb,{color:t.c.textFaint}]}>Cloudflare’s own reports. They are not ARES uptime checks.</Text>
            </View>
          </View>
          <View style={styles.providerMetrics}>{providers.map(({name,label,health})=>
            <View key={name} style={styles.metric}>
              <Text style={[styles.metricLabel, { color: t.c.textFaint }]}>{name}</Text>
              <View style={styles.providerValue}>
                <View style={[styles.dot, { backgroundColor: color(health) }]} />
                <Text style={[styles.metricValue, { color: t.c.text }]}>{label}</Text>
              </View>
            </View>)}
          </View>
          <Text style={[styles.detail,{color:t.c.textMuted}]}>Global feed: {globalAdvisory.label}{globalAdvisory.detail ? ' · '+globalAdvisory.detail : ''}</Text>
        </View>
      </Reveal>
      <Text style={[styles.note, { color: t.c.textFaint }]}>
        The website check verifies a known file. API and Studio checks run server-side; unavailable checks don’t count as failed. Session results reset on reload.
      </Text>
    </View>
  );
}

function Metric({ label, value, t }: { label: string; value: string; t: ReturnType<typeof useTheme> }) {
  return (
    <View style={styles.metric}>
      <Text style={[styles.metricLabel, { color: t.c.textFaint }]}>{label}</Text>
      <Text style={[styles.metricValue, { color: t.c.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 48 },
  overall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  pulse: { width: 12, height: 12, borderRadius: 6 },
  overallText: { fontSize: 16, fontWeight: '700' },
  overallMeta: { fontSize: 12, marginTop: 3 },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  refreshText: { fontSize: 12.5, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  gridItem: { padding: 6 },
  card: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 12, height: '100%' },
  cardTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  cardName: { fontSize: 15, fontWeight: '700' },
  cardBlurb: { fontSize: 12, lineHeight: 17, marginTop: 3 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 11.5, fontWeight: '700' },
  spark: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: 22,
    borderBottomWidth: 1,
    paddingBottom: 3,
  },
  sparkBar: { flex: 1, height: '100%', borderRadius: 1, minWidth: 2 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  metric: { minWidth: 72 },
  metricLabel: { fontSize: 10.5, fontWeight: '600', marginBottom: 2 },
  metricValue: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  detail: { fontSize: 11.5, lineHeight: 16 },
  provider: { marginTop: 8, height:'auto' },
  providerMetrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 9 },
  providerValue: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  note: { fontSize: 11.5, lineHeight: 17, marginTop: 20, maxWidth: 640 },
});
