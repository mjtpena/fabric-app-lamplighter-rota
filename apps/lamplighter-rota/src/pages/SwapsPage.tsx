import { useCallback, useMemo, useState } from 'react';
import { useAsync, usePolling } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Callout,
  DataState,
  EmptyState,
  Field,
  InlineError,
  PageHeader,
  Section,
  Select,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { loadRotaState, offerSwap, replyToSwap } from '../domain/rota';
import { dateKey, evaluateSwap, shiftLabel } from '../domain/rules';
import type { Schema } from '../model';

export function SwapsPage() {
  const { store, viewer } = useApp<Schema>();
  const load = useCallback(() => loadRotaState(store), [store]);
  const asyncState = useAsync(load, [load]);
  const { data: state, reload } = asyncState;
  usePolling(reload, 5000);

  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [selectedToSub, setSelectedToSub] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const memberBySub = useMemo(
    () => new Map((state?.members ?? []).map((m) => [m.personSub, m])),
    [state?.members],
  );

  const myShifts = useMemo(
    () => (state?.effectiveShifts ?? []).filter((s) => s.effectiveMemberSub === viewer.sub),
    [state, viewer.sub],
  );

  const otherMembers = useMemo(
    () => (state?.members ?? []).filter((m) => m.personSub !== viewer.sub),
    [state?.members, viewer.sub],
  );

  const evaluation = useMemo(() => {
    if (!state || !selectedShiftId || !selectedToSub) return null;
    return evaluateSwap(
      selectedShiftId,
      viewer.sub,
      selectedToSub,
      state.effectiveShifts,
      state.members,
      state.leaves,
      state.dayWeights,
    );
  }, [state, selectedShiftId, selectedToSub, viewer.sub]);

  const replyBySwap = useMemo(
    () => new Map((state?.replies ?? []).map((r) => [r.swapId, r])),
    [state?.replies],
  );

  const handleOffer = async () => {
    if (!state || !selectedShiftId || !selectedToSub) return;
    setBusy(true);
    setActionError(null);
    try {
      await offerSwap(store, state, viewer.sub, selectedShiftId, selectedToSub);
      setSelectedShiftId('');
      setSelectedToSub('');
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async (swapId: string, accept: boolean) => {
    if (!state) return;
    setBusy(true);
    setActionError(null);
    try {
      await replyToSwap(store, state, viewer.sub, swapId, accept);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <PageHeader title="Swap post" meta="Rule-checked shift offers" />
      <DataState state={asyncState} isEmpty={(s) => !s.rota}>
        {(s) => (
          <div className="space-y-8">
            {actionError && <InlineError error={actionError} />}

            <Section title="Offer a shift swap">
              {myShifts.length === 0 ? (
                <EmptyState title="No shifts to offer">
                  Only the current holder of a shift can offer it for swap.
                </EmptyState>
              ) : (
                <div className="grid gap-4 md:grid-cols-3">
                  <Field label="Shift to offer" htmlFor="swap-shift">
                    <Select
                      id="swap-shift"
                      aria-label="Shift to offer"
                      value={selectedShiftId}
                      onChange={(e) => setSelectedShiftId(e.target.value)}
                    >
                      <option value="">Choose one of your shifts…</option>
                      {myShifts.map((sh) => (
                        <option key={sh.id} value={sh.id}>
                          {shiftLabel(sh)}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field label="Offer to" htmlFor="swap-to">
                    <Select
                      id="swap-to"
                      aria-label="Offer to"
                      value={selectedToSub}
                      onChange={(e) => setSelectedToSub(e.target.value)}
                    >
                      <option value="">Choose an engineer…</option>
                      {otherMembers.map((m) => (
                        <option key={m.id} value={m.personSub}>
                          {m.personName} ({m.level})
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <div className="flex items-end">
                    <Button
                      variant="primary"
                      disabled={busy || !selectedShiftId || !selectedToSub || (evaluation !== null && !evaluation.allowed)}
                      onClick={handleOffer}
                    >
                      Post swap offer
                    </Button>
                  </div>
                </div>
              )}

              {evaluation && (
                <div className="mt-4" data-testid="swap-evaluation">
                  {evaluation.allowed ? (
                    <Callout tone="ok" title="Rule check passed">
                      Your adjusted burden changes by {evaluation.fromDelta.toFixed(1)} pts (to{' '}
                      {evaluation.fromAfter.toFixed(1)}); recipient changes by +{evaluation.toDelta.toFixed(1)} pts
                      (to {evaluation.toAfter.toFixed(1)}). Closer to team mean ({evaluation.meanBurden.toFixed(1)}):{' '}
                      <strong>{evaluation.closerToMean}</strong>.
                    </Callout>
                  ) : (
                    <Callout tone="bad" title="Swap blocked by hard constraint">
                      {evaluation.reasons.join(' ')}
                    </Callout>
                  )}
                </div>
              )}
            </Section>

            <Section title="Swap board">
              {s.swaps.length === 0 ? (
                <EmptyState title="No swap offers yet">Rule-checked swap offers appear here.</EmptyState>
              ) : (
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Shift</Th>
                        <Th>From</Th>
                        <Th>To</Th>
                        <Th>Status</Th>
                        <Th>Action</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {s.swaps.map((sw) => {
                        const sh = s.shifts.find((x) => x.id === sw.shiftId);
                        const reply = replyBySwap.get(sw.id);
                        const canReply = !reply && sw.toSub === viewer.sub;
                        return (
                          <Tr key={sw.id}>
                            <Td className="font-mono text-xs">
                              {sh ? `${dateKey(sh.day)} ${sh.slot} (${sh.role})` : sw.shiftId}
                            </Td>
                            <Td>{memberBySub.get(sw.fromSub)?.personName ?? sw.fromSub}</Td>
                            <Td>{memberBySub.get(sw.toSub)?.personName ?? sw.toSub}</Td>
                            <Td>
                              {reply ? (
                                <Badge tone={reply.accept ? 'ok' : 'bad'}>
                                  {reply.accept ? 'Accepted' : 'Declined'}
                                </Badge>
                              ) : (
                                <Badge tone="warn">Pending</Badge>
                              )}
                            </Td>
                            <Td>
                              {canReply ? (
                                <div className="flex gap-2">
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    disabled={busy}
                                    onClick={() => handleReply(sw.id, true)}
                                  >
                                    Accept
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={busy}
                                    onClick={() => handleReply(sw.id, false)}
                                  >
                                    Decline
                                  </Button>
                                </div>
                              ) : (
                                <span className="text-xs text-muted">—</span>
                              )}
                            </Td>
                          </Tr>
                        );
                      })}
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
