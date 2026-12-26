/** "Confirm on your phone": a code to scan with the signed-in phone, and the wait for its answer. */
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Device from 'expo-device';
import { apiBase } from '@/api/config';
import { openStream } from '@/api/sse';
import { Loading, Muted, Problem } from '@/components/ui';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { cancelApproval, readApproval, startApproval, useCountdown, type Approval, type Quote } from './quote';
import { tr } from '@/i18n/tr';

const FINAL: Approval['status'][] = ['approved', 'declined', 'expired', 'cancelled'];

export function ApprovalPanel({ quote, onApproved, onBack }: { quote: Quote; onApproved: (approvalId: string) => void; onBack: () => void }) {
  const [approval, setApproval] = useState<Approval>();
  const [error, setError] = useState<unknown>();
  const [lost, setLost] = useState(false);
  const started = useRef(false);
  const done = useRef(false);
  const left = useCountdown(approval?.expiresAt);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startApproval(quote.quoteId, Device.deviceName || Device.modelName || 'This device').then(setApproval, setError);
  }, [quote.quoteId]);

  const id = approval?.approvalId;
  const final = !!approval && FINAL.includes(approval.status);
  // The server streams every change; reading it now and then is the net under the stream.
  useEffect(() => {
    if (!id || final) return;
    let misses = 0;
    const read = () => readApproval(id).then(a => { misses = 0; setLost(false); setApproval(a); }, () => { if (++misses >= 3) setLost(true); });
    const t = setInterval(read, 5000);
    const stop = openStream(approval?.statusStream ?? `/approvals/${encodeURIComponent(id)}/stream`, {
      onEvent: e => { if (e.event === 'heartbeat') return; read(); },
      onState: s => { if (s === 'live') setLost(false); },
    });
    return () => { clearInterval(t); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, final]);

  useEffect(() => {
    if (approval?.status === 'approved' && !done.current) { done.current = true; onApproved(approval.approvalId); }
  }, [approval, onApproved]);

  const status = approval?.status;
  const ended = status === 'declined' || status === 'expired' || status === 'cancelled';
  const qr = approval?.qrImageUrl ? (/^https?:/.test(approval.qrImageUrl) ? approval.qrImageUrl : `${apiBase()}${approval.qrImageUrl}`) : undefined;
  const subject = approval?.subject;
  return (
    <View style={styles.box} accessibilityLiveRegion="polite">
      <Text style={styles.title}>{approval?.title ?? 'Confirm on your phone'}</Text>
      {!approval && !error ? <Loading /> : null}
      <Problem error={error} />
      {approval && !ended ? (
        <>
          <Muted>{approval.description ?? 'Open Immerzap on your phone, signed in to the same account, and scan this code.'}</Muted>
          {qr ? <Image source={{ uri: qr }} style={styles.qr} accessibilityLabel={tr('Code to scan with your phone')} /> : null}
          <Text style={styles.state}>
            {lost ? 'Connection lost. Trying again…' : status === 'scanned' ? 'Scanned. Approve on your phone.' : status === 'processing' ? 'Approving…' : `Waiting for your phone · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
          </Text>
          {subject ? <Muted>{[subject.selection, subject.market, subject.match].filter(Boolean).join(' · ')}{subject.decimalOdds ? ` at ${subject.decimalOdds}` : ''}</Muted> : null}
        </>
      ) : null}
      {ended ? <Text style={styles.state}>{status === 'declined' ? 'Declined on your phone. Nothing was bet.' : status === 'expired' ? 'The code expired. Nothing was bet.' : 'Cancelled. Nothing was bet.'}</Text> : null}
      <Pressable
        accessibilityRole="button" style={styles.ghost}
        onPress={() => { if (approval && !FINAL.includes(approval.status)) cancelApproval(approval.approvalId).catch(() => undefined); onBack(); }}
      >
        <Text style={styles.ghostText}>{ended ? 'Back to the price' : 'Cancel'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.m, alignItems: 'stretch' },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  qr: { width: 200, height: 200, alignSelf: 'center', backgroundColor: colors.text, borderRadius: radius.md },
  state: { color: colors.text, fontSize: sizes.s, ...typography.mono, textAlign: 'center' },
  ghost: { alignItems: 'center', paddingVertical: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi },
  ghostText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
});
