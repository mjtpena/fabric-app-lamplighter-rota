import { useCallback, useMemo } from 'react';
import { SimpleBarChart } from '@x10/shared/charts';
import { useAsync, usePolling } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import { Badge, DataState, PageHeader, Section, Stat, StatStrip, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import { loadRotaState } from '../domain/rota';
import { giniCoefficient } from '../domain/rules';
import type { Schema } from '../model';

export function LedgerPage() {
  const { store } = useApp<Schema>();
  const load = useCallback(() => loadRotaState(store), [store]);
  const asyncState = useAsync(load, [load]);
  const { data: state, reload } = asyncState;
  usePolling(reload, 5000);

  const chartData = useMemo(
    () =>
      (state?.ledger ?? []).map((r) => ({
        name: r.member.personName.split(' ')[0],
        value: r.adjustedBurden,
      })),
    [state?.ledger],
  );

  const stats = useMemo(() => {
    if (!state || state.ledger.length === 0) return { mean: 0, spread: 0, gini: 0 };
    const burdens = state.ledger.map((r) => r.burden);
    const adjusted = state.ledger.map((r) => r.adjustedBurden);
    return {
      mean: burdens.reduce((a, b) => a + b, 0) / burdens.length,
      spread: Math.max(...adjusted) - Math.min(...adjusted),
      gini: giniCoefficient(adjusted),
    };
  }, [state]);

  return (
    <AppShell>
      <PageHeader title="Burden ledger" meta="Running burden with multi-year carry" />
      <DataState state={asyncState} isEmpty={(s) => !s.rota}>
        {(s) => (
          <div className="space-y-8">
            <StatStrip>
              <Stat label="Mean burden" value={`${stats.mean.toFixed(1)} pts`} />
              <Stat label="Adjusted spread" value={`${stats.spread.toFixed(1)} pts`} />
              <Stat label="Gini index" value={stats.gini.toFixed(3)} />
            </StatStrip>

            <Section title="Adjusted burden (burden − carry)">
              <div className="h-64 w-full">
                <SimpleBarChart
                  data={chartData}
                  xKey="name"
                  series={[{ key: 'value', label: 'Adjusted burden' }]}
                  title="Adjusted burden by engineer"
                  summary="Bar chart of each engineer's running burden minus prior-year carry-forward."
                />
              </div>
            </Section>

            <Section title="Engineer ledger">
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Engineer</Th>
                      <Th>Level</Th>
                      <Th numeric>Shifts</Th>
                      <Th numeric>Peak days</Th>
                      <Th numeric>Carry in</Th>
                      <Th numeric>Burden</Th>
                      <Th numeric>Adjusted</Th>
                      <Th numeric>Next carry</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {s.ledger.map((row) => (
                      <Tr key={row.member.id}>
                        <Td className="font-medium">{row.member.personName}</Td>
                        <Td className="capitalize">{row.member.level}</Td>
                        <Td numeric>{row.shiftCount}</Td>
                        <Td numeric>
                          <span className="inline-flex items-center gap-1.5">
                            <span>{row.peakCount}</span>
                            {row.peakCount > 1 && <Badge tone="warn">Double</Badge>}
                          </span>
                        </Td>
                        <Td numeric>{row.member.carry > 0 ? `+${row.member.carry}` : row.member.carry}</Td>
                        <Td numeric>{row.burden.toFixed(1)}</Td>
                        <Td numeric>{row.adjustedBurden.toFixed(1)}</Td>
                        <Td numeric>
                          {row.nextCarry > 0 ? `+${row.nextCarry.toFixed(1)}` : row.nextCarry.toFixed(1)}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            </Section>
          </div>
        )}
      </DataState>
    </AppShell>
  );
}
