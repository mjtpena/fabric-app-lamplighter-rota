import { useCallback, useMemo, useState } from 'react';
import { useAsync, usePolling } from '@x10/shared/lib';
import { AdminOnly, AppShell, useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Callout,
  DataState,
  InlineError,
  Input,
  PageHeader,
  Section,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { loadRotaState, publishRota, runRotaSolver, updateDayWeight } from '../domain/rota';
import { canPublishRota, dateKey, giniCoefficient, type SolveResult } from '../domain/rules';
import type { Schema } from '../model';

export function DeskPage() {
  const { store, isAdmin } = useApp<Schema>();
  const load = useCallback(() => loadRotaState(store), [store]);
  const asyncState = useAsync(load, [load]);
  const { data: state, reload } = asyncState;
  usePolling(reload, 5000);

  const [seedNum, setSeedNum] = useState('2026');
  const [lastSolve, setLastSolve] = useState<SolveResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const publishCheck = useMemo(() => {
    if (!state) return { ok: false, reasons: [] };
    return canPublishRota(state.effectiveShifts, state.members, state.leaves, state.dayWeights);
  }, [state]);

  const currentMetrics = useMemo(() => {
    if (!state || state.ledger.length === 0) return { gini: 0, spread: 0, unfilled: 0 };
    const vals = state.ledger.map((r) => r.adjustedBurden);
    return {
      gini: giniCoefficient(vals),
      spread: Math.round((Math.max(...vals) - Math.min(...vals)) * 10) / 10,
      unfilled: state.effectiveShifts.filter((s) => !s.effectiveMemberSub).length,
    };
  }, [state]);

  const handleSolve = async (clearExisting: boolean) => {
    if (!state) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await runRotaSolver(store, state, isAdmin, Number(seedNum) || 2026, clearExisting);
      setLastSolve(res);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    if (!state) return;
    setBusy(true);
    setActionError(null);
    try {
      await publishRota(store, state, isAdmin);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleWeightBump = async (dayId: string, curWeight: number, label: string, delta: number) => {
    if (!state) return;
    setBusy(true);
    setActionError(null);
    try {
      await updateDayWeight(store, state, isAdmin, dayId, Math.max(0.5, curWeight + delta), label);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <PageHeader title="Rota desk" meta="Weights, solver & publish" />
      <DataState state={asyncState} isEmpty={(s) => !s.rota}>
        {(s) =>
          s.rota ? (
            <div className="space-y-8">
              {actionError && <InlineError error={actionError} />}

              <StatStrip>
                <Stat label="Status" value={s.rota.status} />
                <Stat label="Gini index" value={currentMetrics.gini.toFixed(3)} />
                <Stat label="Max–min spread" value={`${currentMetrics.spread.toFixed(1)} pts`} />
                <Stat label="Unfilled shifts" value={String(currentMetrics.unfilled)} />
              </StatStrip>

              {!isAdmin && (
                <Callout tone="info" title="Manager controls">
                  Switch to the Rota manager persona to adjust day weights, run the solver, or publish.
                </Callout>
              )}

              <AdminOnly>
                <Section title="Solver & publishing">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="w-36">
                      <label className="mb-1 block text-xs font-medium text-muted" htmlFor="solver-seed">
                        Solver seed
                      </label>
                      <Input
                        id="solver-seed"
                        type="number"
                        value={seedNum}
                        onChange={(e) => setSeedNum(e.target.value)}
                      />
                    </div>
                    <Button variant="primary" disabled={busy} onClick={() => handleSolve(false)}>
                      Fill gaps with solver
                    </Button>
                    <Button variant="secondary" disabled={busy} onClick={() => handleSolve(true)}>
                      Re-solve full rota
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy || !publishCheck.ok || s.rota.status === 'published'}
                      onClick={handlePublish}
                    >
                      {s.rota.status === 'published' ? 'Published' : 'Publish rota'}
                    </Button>
                  </div>

                  {!publishCheck.ok && s.rota.status !== 'published' && (
                    <div className="mt-4">
                      <Callout tone="warn" title="Cannot publish yet">
                        {publishCheck.reasons.join(' ')}
                      </Callout>
                    </div>
                  )}

                  {lastSolve && (
                    <div className="mt-4">
                      <Callout tone="ok" title="Solver finished">
                        {lastSolve.iterations} iterations · Gini {lastSolve.gini.toFixed(3)} · Spread{' '}
                        {lastSolve.spread.toFixed(1)} pts · Unfilled {lastSolve.unfilledCount}.
                      </Callout>
                    </div>
                  )}
                </Section>

                <Section title="Holiday day weights">
                  <TableWrap>
                    <Table>
                      <thead>
                        <Tr>
                          <Th>Date</Th>
                          <Th>Label</Th>
                          <Th numeric>Weight</Th>
                          <Th>Adjust</Th>
                        </Tr>
                      </thead>
                      <tbody>
                        {s.days.map((d) => (
                          <Tr key={d.id}>
                            <Td className="font-mono">{dateKey(d.day)}</Td>
                            <Td>
                              <span className="inline-flex items-center gap-2">
                                <span>{d.label}</span>
                                {d.weight >= 3 && <Badge tone="warn">Peak</Badge>}
                              </span>
                            </Td>
                            <Td numeric>{d.weight.toFixed(1)}×</Td>
                            <Td>
                              <div className="flex gap-1.5">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={busy || d.weight <= 0.5}
                                  onClick={() => handleWeightBump(d.id, d.weight, d.label, -0.5)}
                                >
                                  −0.5
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={busy || d.weight >= 10}
                                  onClick={() => handleWeightBump(d.id, d.weight, d.label, 0.5)}
                                >
                                  +0.5
                                </Button>
                              </div>
                            </Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                  </TableWrap>
                </Section>
              </AdminOnly>
            </div>
          ) : null
        }
      </DataState>
    </AppShell>
  );
}
