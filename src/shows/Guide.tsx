/** How a game is played, as the server writes it: goal, steps, scoring and tips. */
import { useState } from 'react';
import { Body, Button, Card, Heading, Muted } from '@/components/ui';
import { Sheet } from '@/studio/Sheet';
import type { Guide } from './api';
import { tr } from '@/i18n/tr';

export function GuideCard({ guide, title = 'How to play' }: { guide?: Guide; title?: string }) {
  if (!guide) return null;
  return (
    <Card title={tr(title)}>
      <Body>{guide.goal}</Body>
      {guide.steps?.map((s, i) => <Muted key={i}>{`${i + 1}. ${s}`}</Muted>)}
      {guide.scoring ? <Muted>{`${tr('Scoring')}: ${guide.scoring}`}</Muted> : null}
      {guide.tips?.length ? <Heading>{tr('Tips')}</Heading> : null}
      {guide.tips?.map((t, i) => <Muted key={i}>{`• ${t}`}</Muted>)}
    </Card>
  );
}

/** A button that opens the guide in a sheet. `first` opens it once, the first time this game is seen in this visit. */
const seen = new Set<string>();
export function HowToPlay({ guide, gameId, first }: { guide?: Guide; gameId: string; first?: boolean }) {
  const [open, setOpen] = useState(() => !!first && !!guide && !seen.has(gameId));
  if (!guide) return null;
  const close = () => { seen.add(gameId); setOpen(false); };
  return (
    <>
      <Button secondary label={tr('HOW TO PLAY')} onPress={() => setOpen(true)} />
      {open ? <Sheet title={tr('How to play')} onClose={close}><GuideCard guide={guide} title={tr('Before you start')} /><Button label={tr('GOT IT')} onPress={close} /></Sheet> : null}
    </>
  );
}
