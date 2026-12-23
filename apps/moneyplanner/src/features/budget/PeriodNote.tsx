// A free note for one budget period ("Eid gifts", "car service due"), saved when the field loses focus. A blank
// note is deleted.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Card, T, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useRepoMutation, useRepoQuery } from '@/data/DataProvider';
import type { ISODate } from '@/types';

export function PeriodNoteCard({ periodStart }: { periodStart: ISODate }) {
  const { data: notes } = useRepoQuery((r) => r.listPeriodNotes());
  if (notes === undefined) return null;
  const saved = notes.find((n) => n.periodStart === periodStart)?.text ?? '';
  // A new key per period (and per saved text) starts the draft from what is stored.
  return <NoteBody key={periodStart} periodStart={periodStart} saved={saved} />;
}

function NoteBody({ periodStart, saved }: { periodStart: ISODate; saved: string }) {
  const [text, setText] = useState(saved);
  const [status, setStatus] = useState<'idle' | 'saved' | 'failed'>('idle');
  const write = useRepoMutation((r, value: string) => r.setPeriodNote({ periodStart, text: value }));
  // What is typed and what is stored, for the save when the field goes away (another period, another tab): Android
  // does not always blur a field that unmounts.
  const typed = useRef(saved);
  const stored = useRef(saved.trim());

  const save = async () => {
    const value = text.trim();
    if (value === stored.current) return;
    try {
      await write(value);
      stored.current = value;
      setStatus('saved');
    } catch {
      setStatus('failed');
    }
  };

  useEffect(
    () => () => {
      const value = typed.current.trim();
      if (value !== stored.current) void write(value).catch(() => undefined);
    },
    [write],
  );

  return (
    <Card testID="budget-note" style={styles.card}>
      <T variant="heading" accessibilityRole="header">Notes for this period</T>
      <TextField
        label="Note"
        value={text}
        onChangeText={(v) => {
          typed.current = v;
          setText(v);
          setStatus('idle');
        }}
        onBlur={save}
        placeholder="Eid gifts, a trip, a bill that's coming…"
        multiline
        testID="budget-note-input"
      />
      {status !== 'idle' && (
        <T variant="caption" tone={status === 'failed' ? 'negative' : 'secondary'} testID="budget-note-status">
          {status === 'failed' ? 'Could not save the note. Try again.' : 'Note saved.'}
        </T>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
});
