import { usePageTitleContext } from '@/app/_layout';
import { useTheme } from '@/components/shared/theme';
import { Card, PageHeader } from '@/components/shared/ui';
import { usePreviewFeedback } from '@/components/shared/usePreviewFeedback';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { StyleSheet, Text, View } from 'react-native';

const CATEGORIES = [
  ['feedback', 'General feedback'],
  ['bug', 'Report an issue'],
  ['idea', 'Suggest an idea'],
] as const;
const LIMIT = 2000;

export default function FeedbackPage() {
  const t = useTheme();
  const enabled = usePreviewFeedback();
  const { setPageTitleInfo } = usePageTitleContext();
  const [category, setCategory] = useState<string>('feedback');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<{ good: boolean; text: string } | null>(null);
  const pending = useRef<string | null>(null);

  useEffect(() => {
    setPageTitleInfo({ customSuffix: 'Feedback' });
  }, [setPageTitleInfo]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const form = new FormData(event.currentTarget);
    const text = message.trim();
    if (text.length < 8 || text.length > LIMIT) {
      setOutcome({ good: false, text: 'Enter between 8 and 2,000 characters.' });
      return;
    }
    setSending(true);
    setOutcome(null);
    try {
      pending.current ??= crypto.randomUUID();
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pending.current, category, message: text, website: form.get('website') ?? '' }),
        signal: AbortSignal.timeout(12000),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.received === true) {
        setMessage('');
        pending.current = null;
        setOutcome({ good: true, text: 'Feedback received. Thank you.' });
      } else {
        setOutcome({ good: false, text: typeof result?.error === 'string' ? result.error : 'Couldn’t confirm receipt. Your text is still here; try again.' });
      }
    } catch {
      setOutcome({ good: false, text: 'Couldn’t confirm receipt. Your text is still here; try again.' });
    } finally {
      setSending(false);
    }
  }

  const field: CSSProperties = {
    font: 'inherit', fontSize: 14, color: t.c.text, background: t.c.field,
    border: `1px solid ${t.c.border}`, borderRadius: 8, padding: '9px 10px',
    width: '100%', boxSizing: 'border-box', colorScheme: t.isDark ? 'dark' : 'light',
  };
  const label: CSSProperties = { display: 'block', marginBottom: 5, color: t.c.text, fontSize: 13, fontWeight: 600 };

  return (
    <View style={styles.page}>
      <PageHeader title="Feedback" subtitle="Suggest an idea, report an issue, or tell us what’s working." />
      <Card>
        {enabled ? (
          <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
            <div>
              <label htmlFor="feedback-category" style={label}>Category</label>
              <select id="feedback-category" value={category} disabled={sending} style={field}
                onChange={(event) => { setCategory(event.currentTarget.value); pending.current = null; setOutcome(null); }}>
                {CATEGORIES.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="feedback-message" style={label}>What would you like us to know?</label>
              <textarea id="feedback-message" required minLength={8} maxLength={LIMIT} rows={5}
                aria-describedby="feedback-note" value={message} disabled={sending} style={{ ...field, resize: 'vertical' }}
                onChange={(event) => { setMessage(event.currentTarget.value); pending.current = null; setOutcome(null); }} />
              <p id="feedback-note" style={{ margin: '4px 0 0', fontSize: 12, color: t.c.textMuted }}>
                No sign-in needed. Please don’t include personal information.
              </p>
            </div>
            <div aria-hidden="true" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
              <input name="website" tabIndex={-1} autoComplete="off" />
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="submit" disabled={sending} style={{
                border: `1px solid ${t.c.border}`, background: t.c.bgSubtle, color: t.c.text,
                fontSize: 13, fontWeight: 600, borderRadius: 8, minHeight: 42, padding: '0 13px',
                cursor: sending ? 'wait' : 'pointer',
              }}>{sending ? 'Sending…' : 'Send feedback'}</button>
              <span role="status" style={{ color: outcome?.good === false ? t.c.danger : t.c.textMuted, fontSize: 13 }}>{outcome?.text}</span>
            </div>
          </form>
        ) : <Text style={[t.font.body, { color: t.c.textMuted }]}>The feedback form is not available on this site.</Text>}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({ page: { alignSelf: 'center', width: '100%', maxWidth: 560 } });
