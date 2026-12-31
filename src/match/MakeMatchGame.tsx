/** Make a game for a match, drawn from the server's templates (GET /match-games/templates): one form for every template. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { SheetContext, useRouteParams } from '@/components/sheetContext';
import { Button, Chip, Field, go, Loading, Muted, Problem, Screen, Wrap } from '@/components/ui';
import { useMatchExperience, useResource, type Player } from '@/match/api';
import { newKey } from '@/play/quote';
import { SignedIn } from '@/predict/parts';
import { colors, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { KINDS, useMatchGames } from './matchGames';

interface FieldDef { key: string; type: 'text' | 'text_list' | 'option_index' | 'number' | 'choice' | 'team'; label: string; required?: boolean; maxLength?: number; min?: number; max?: number; default?: number; choices?: number[] }
interface Template { templateId: string; kind: string; title: string; description?: string; source: 'match_event' | 'host' | 'crowd'; fields: FieldDef[]; points?: number }
const WHO: Record<string, string> = { private: 'Only me', friends: 'My friends', public: 'Everyone' };
const MULTI = new Set(['trivia', 'bracket']);

export default function MakeMatchGame() {
  const sheet = useContext(SheetContext);
  const { matchId = '' } = useRouteParams<{ matchId?: string }>();
  const client = useQueryClient();
  const exp = useMatchExperience(matchId).data;
  const players = useResource<{ players: Player[] }>(exp?.resources.players, 'players', exp?.revision);
  const games = useMatchGames(matchId).data;
  const templates = useQuery({ queryKey: ['match-game-templates', matchId], enabled: !!exp, retry: false, queryFn: () => api<{ templates: Template[] }>(`/match-games/templates?sport=${encodeURIComponent(exp!.match.sport)}&matchId=${encodeURIComponent(matchId)}`) });
  const [id, setId] = useState<string>();
  const [visibility, setVisibility] = useState('friends');
  // One set of answers per round; the single-round kinds use the first.
  const [rounds, setRounds] = useState<Record<string, unknown>[]>([{}]);
  const t = templates.data?.templates.find(x => x.templateId === id);
  const key = useState(() => newKey('mg'))[0];
  const set = (n: number, k: string, v: unknown) => setRounds(rs => rs.map((r, i) => (i === n ? { ...r, [k]: v } : r)));
  const filled = (f: FieldDef, r: Record<string, unknown>) => {
    const v = r[f.key];
    if (!f.required) return true;
    if (f.type === 'text_list') return Array.isArray(v) && v.filter(x => String(x).trim()).length >= (f.min ?? 2);
    if (f.type === 'text') return String(v ?? '').trim().length > 2;
    return v != null && v !== '';
  };
  const ready = !!t && rounds.every(r => t.fields.every(f => filled(f, r)));
  const make = useMutation({
    mutationFn: () => {
      if (t!.source === 'match_event') return api('/match-games', { body: { matchId, templateId: t!.templateId, parameters: rounds[0], visibility, idempotencyKey: key } });
      const body = { matchId, kind: t!.kind, title: String(rounds[0]?.prompt ?? t!.title).slice(0, 80), resolveSource: t!.source, visibility, idempotencyKey: key,
        rounds: rounds.map(r => ({ prompt: r.prompt, options: ((r.options as string[]) ?? ['Over', 'Under']).filter(x => String(x).trim()), ...(r.answer != null ? { answer: r.answer } : {}), ...(r.locksInMinutes ? { locksInMinutes: r.locksInMinutes } : {}) })) };
      return api('/match-games', { body });
    },
    onSuccess: () => { client.invalidateQueries({ queryKey: ['match-games', matchId] }); if (sheet) sheet.close(); else go(`/match/${encodeURIComponent(matchId)}`); },
  });

  const draw = (f: FieldDef, n: number) => {
    const r = rounds[n]!;
    switch (f.type) {
      case 'text': return <Field key={f.key} label={f.label} value={String(r[f.key] ?? '')} maxLength={f.maxLength} onChangeText={v => set(n, f.key, v)} />;
      case 'text_list': {
        const list = (r[f.key] as string[] | undefined) ?? ['', ''];
        return (
          <View key={f.key} style={{ gap: spacing.xs }}>
            <Text style={styles.h}>{f.label}</Text>
            {list.map((v, i) => <Field key={i} value={v} maxLength={f.maxLength} placeholder={`${tr('Answer')} ${i + 1}`} onChangeText={x => set(n, f.key, list.map((y, j) => (j === i ? x : y)))} />)}
            {list.length < (f.max ?? 4) ? <Button secondary label={tr('ADD AN ANSWER')} onPress={() => set(n, f.key, [...list, ''])} /> : null}
          </View>
        );
      }
      case 'option_index': {
        const list = ((r.options as string[] | undefined) ?? []).map((v, i) => ({ v, i })).filter(x => x.v.trim());
        return <View key={f.key} style={{ gap: spacing.xs }}><Text style={styles.h}>{f.label}</Text><Wrap>{list.map(x => <Chip key={x.i} label={x.v} on={r[f.key] === x.i} onPress={() => set(n, f.key, x.i)} />)}</Wrap>{!list.length ? <Muted>{tr('Write the answers first.')}</Muted> : null}</View>;
      }
      case 'number': return <Field key={f.key} label={f.label} keyboardType="number-pad" value={String(r[f.key] ?? f.default ?? '')} onChangeText={v => set(n, f.key, v ? Math.min(f.max ?? 999, Number(v.replace(/\D/g, ''))) : undefined)} />;
      case 'team': return <View key={f.key} style={{ gap: spacing.xs }}><Text style={styles.h}>{f.label}</Text><Wrap>{(exp?.match.teams ?? []).map(x => <Chip key={x.teamId} label={x.name} on={r[f.key] === x.teamId} onPress={() => set(n, f.key, x.teamId)} />)}</Wrap></View>;
      case 'choice': {
        // Players are not in the template: they come from the match.
        if (f.key === 'playerId') return <View key={f.key} style={{ gap: spacing.xs }}><Text style={styles.h}>{f.label}</Text><Wrap>{(players.data?.players ?? []).map(p => <Chip key={p.playerId} label={p.displayName} on={r[f.key] === p.playerId} onPress={() => set(n, f.key, p.playerId)} />)}</Wrap></View>;
        return <View key={f.key} style={{ gap: spacing.xs }}><Text style={styles.h}>{f.label}</Text><Wrap>{(f.choices ?? []).map(c => <Chip key={c} label={String(c)} on={r[f.key] === c} onPress={() => set(n, f.key, c)} />)}</Wrap></View>;
      }
    }
  };

  const reason = games && !games.canCreate ? games.reason : undefined;
  return (
    <Screen title={tr('Make a game')} dialogTitle={tr('Make a game')}>
      <SignedIn what={tr('make a game')}>
        {templates.isLoading || !exp ? <Loading /> : null}
        {reason ? <Muted>{reason}</Muted> : null}
        {!reason ? (
          <View style={{ gap: spacing.m }}>
            <Wrap>{(templates.data?.templates ?? []).map(x => <Chip key={x.templateId} label={x.title} on={id === x.templateId} onPress={() => { setId(x.templateId); setRounds([{}]); }} />)}</Wrap>
            {t ? (
              <>
                {t.description ? <Muted>{t.description.replace('{player}', tr('a player')).replace('{team}', tr('a team')).replace('{threshold}', tr('a number'))}</Muted> : null}
                {t.source === 'match_event' ? <Muted>{tr('The live match decides this one. Nobody has to reveal the answer.')}</Muted> : null}
                {rounds.map((_, n) => <View key={n} style={{ gap: spacing.s }}>{rounds.length > 1 ? <Text style={styles.h}>{`${tr('Round')} ${n + 1}`}</Text> : null}{t.fields.map(f => draw(f, n))}</View>)}
                {MULTI.has(t.kind) && rounds.length < 8 ? <Button secondary label={tr('ADD ANOTHER ROUND')} onPress={() => setRounds(rs => [...rs, {}])} /> : null}
                <Text style={styles.h}>{tr('Who can play')}</Text>
                <Wrap>{Object.entries(WHO).map(([k, v]) => <Chip key={k} label={tr(v)} on={visibility === k} onPress={() => setVisibility(k)} />)}</Wrap>
                <Muted>{tr(`${KINDS[t.kind] ?? t.kind}: right answers earn Play Points.`)}</Muted>
                <Button label={tr('CREATE GAME')} disabled={!ready} busy={make.isPending} onPress={() => make.mutate()} />
              </>
            ) : null}
            <Problem error={make.error ?? templates.error} />
          </View>
        ) : null}
      </SignedIn>
    </Screen>
  );
}

const styles = StyleSheet.create({ h: { color: colors.text, fontSize: sizes.m, fontWeight: '800' } });
