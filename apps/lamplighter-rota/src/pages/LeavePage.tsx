import { useCallback, useMemo, useState } from 'react';
import { useAsync, usePolling } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Button,
  DataState,
  EmptyState,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { addLeave, deleteLeave, loadRotaState } from '../domain/rota';
import { dateKey } from '../domain/rules';
import type { Schema } from '../model';

export function LeavePage() {
  const { store, viewer } = useApp<Schema>();
  const load = useCallback(() => loadRotaState(store), [store]);
  const asyncState = useAsync(load, [load]);
  const { data: state, reload } = asyncState;
  usePolling(reload, 5000);

  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const memberBySub = useMemo(
    () => new Map((state?.members ?? []).map((m) => [m.personSub, m])),
    [state?.members],
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state) return;
    setBusy(true);
    setActionError(null);
    try {
      await addLeave(store, state, viewer.sub, startsOn, endsOn, note);
      setStartsOn('');
      setEndsOn('');
      setNote('');
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <PageHeader title="Leave book" meta="Engineers own their holiday leave dates" />
      <DataState state={asyncState} isEmpty={(s) => !s.rota}>
        {(s) => (
          <div className="space-y-8">
            {actionError && <InlineError error={actionError} />}

            <Section title="Mark your leave">
              <form className="grid gap-4 md:grid-cols-4" onSubmit={handleAdd}>
                <Field label="Starts on" htmlFor="leave-start">
                  <Input
                    id="leave-start"
                    aria-label="Starts on"
                    type="date"
                    value={startsOn}
                    onChange={(e) => setStartsOn(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Ends on" htmlFor="leave-end">
                  <Input
                    id="leave-end"
                    aria-label="Ends on"
                    type="date"
                    value={endsOn}
                    onChange={(e) => setEndsOn(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Note (optional)" htmlFor="leave-note">
                  <Input
                    id="leave-note"
                    aria-label="Note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Family travel"
                    maxLength={100}
                  />
                </Field>
                <div className="flex items-end">
                  <Button type="submit" variant="primary" disabled={busy}>
                    Save leave
                  </Button>
                </div>
              </form>
            </Section>

            <Section title="Recorded leave">
              {s.leaves.length === 0 ? (
                <EmptyState title="No leave recorded">
                  Add holiday dates above so the solver keeps them clear.
                </EmptyState>
              ) : (
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Engineer</Th>
                        <Th>From</Th>
                        <Th>To</Th>
                        <Th>Note</Th>
                        <Th>Action</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {s.leaves.map((lv) => (
                        <Tr key={lv.id}>
                          <Td className="font-medium">
                            {memberBySub.get(lv.personSub)?.personName ?? lv.personSub}
                          </Td>
                          <Td className="font-mono">{dateKey(lv.startsOn)}</Td>
                          <Td className="font-mono">{dateKey(lv.endsOn)}</Td>
                          <Td className="text-muted">{lv.note ?? '—'}</Td>
                          <Td>
                            {lv.personSub === viewer.sub ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    await deleteLeave(store, viewer.sub, lv);
                                    await reload();
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                              >
                                Remove
                              </Button>
                            ) : (
                              <span className="text-xs text-muted">—</span>
                            )}
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrap>
              )}
            </Section>
          </div>
        )}
      </DataState>
    </AppShell>
  );
}
