import { useCallback, useMemo } from 'react';
import { useAsync, usePolling } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import { Badge, DataState, EmptyState, PageHeader, Stat, StatStrip, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import { ROLE_FACTOR, SLOT_FACTOR, SLOT_HOURS } from '../domain/config';
import { loadRotaState } from '../domain/rota';
import { dateKey, shiftBurden } from '../domain/rules';
import type { Schema } from '../model';

export function RoundPage() {
  const { store, viewer } = useApp<Schema>();
  const load = useCallback(() => loadRotaState(store), [store]);
  const asyncState = useAsync(load, [load]);
  const { data: state, reload } = asyncState;
  usePolling(reload, 5000);

  const myRow = useMemo(
    () => state?.ledger.find((r) => r.member.personSub === viewer.sub) ?? null,
    [state, viewer.sub],
  );

  const myShifts = useMemo(
    () => (state?.effectiveShifts ?? []).filter((s) => s.effectiveMemberSub === viewer.sub),
    [state, viewer.sub],
  );

  return (
    <AppShell>
      <PageHeader title="Lamplighter's round" meta={viewer.name} />
      <DataState state={asyncState} isEmpty={(s) => !s.rota}>
        {(s) => (
          <div className="space-y-6">
            <StatStrip>
              <Stat label="My shifts" value={String(myShifts.length)} />
              <Stat label="Burden points" value={myRow ? myRow.burden.toFixed(1) : '0.0'} />
              <Stat
                label="Carry in"
                value={myRow ? (myRow.member.carry > 0 ? `+${myRow.member.carry}` : String(myRow.member.carry)) : '0'}
              />
              <Stat
                label="Next carry"
                value={myRow ? (myRow.nextCarry > 0 ? `+${myRow.nextCarry.toFixed(1)}` : myRow.nextCarry.toFixed(1)) : '0.0'}
              />
            </StatStrip>

            {myShifts.length === 0 ? (
              <EmptyState title="No shifts assigned to you">
                Switch to an engineer persona in the demo switcher to inspect their holiday round.
              </EmptyState>
            ) : (
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Day</Th>
                      <Th>Label</Th>
                      <Th>Slot</Th>
                      <Th>Role</Th>
                      <Th>Formula</Th>
                      <Th numeric>Burden</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {myShifts.map((sh) => {
                      const dk = dateKey(sh.day);
                      const d = s.days.find((x) => dateKey(x.day) === dk);
                      const w = d?.weight ?? 1;
                      const pts = shiftBurden(sh.slot, sh.role, w);
                      return (
                        <Tr key={sh.id}>
                          <Td className="font-mono">{dk}</Td>
                          <Td>
                            <span className="inline-flex items-center gap-2">
                              <span>{d?.label ?? ''}</span>
                              {w >= 3 && <Badge tone="warn">Peak</Badge>}
                              {sh.swappedCount > 0 && <Badge tone="info">Swapped</Badge>}
                            </span>
                          </Td>
                          <Td className="capitalize">{sh.slot}</Td>
                          <Td className="capitalize">{sh.role}</Td>
                          <Td className="font-mono text-xs text-muted">
                            {SLOT_HOURS[sh.slot]}h × {w.toFixed(1)} × {SLOT_FACTOR[sh.slot]} × {ROLE_FACTOR[sh.role]}
                          </Td>
                          <Td numeric>{pts.toFixed(1)}</Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableWrap>
            )}
          </div>
        )}
      </DataState>
    </AppShell>
  );
}
