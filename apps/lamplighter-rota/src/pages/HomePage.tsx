import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAsync, usePolling } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  DataState,
  FloatingPanel,
  Legend,
  LensBar,
  StagePage,
  Table,
  TableWrap,
  Td,
  Th,
  TodayPanel,
  Tr,
  ViewAsSwitch,
  ViewToggle,
  useHotkeys,
  type TodayItem,
} from '@x10/shared/ui';

import { LamplighterLane, memberColor, type LaneLens } from '../components/LamplighterLane';
import { loadRotaState } from '../domain/rota';
import { dateKey, shiftBurden } from '../domain/rules';
import type { Schema } from '../model';

const LENSES: Array<{ value: LaneLens; label: string }> = [
  { value: 'person', label: 'Person' },
  { value: 'weight', label: 'Burden weight' },
  { value: 'violations', label: 'Violations' },
  { value: 'slot', label: 'Slot' },
  { value: 'carry', label: 'Carry-forward' },
];

export function HomePage() {
  const { store, viewer, isAdmin } = useApp<Schema>();
  const navigate = useNavigate();
  const [view, setView] = useState<'stage' | 'list'>('stage');
  const [lens, setLens] = useState<LaneLens>('person');
  const [viewAs, setViewAs] = useState<'manager' | 'engineer'>(isAdmin ? 'manager' : 'engineer');
  const [focusedDayKey, setFocusedDayKey] = useState<string | null>(null);

  const load = useCallback(() => loadRotaState(store), [store]);
  const asyncState = useAsync(load, [load]);
  const { data: state, reload } = asyncState;
  usePolling(reload, 5000);

  useHotkeys({
    '1': () => setLens('person'),
    '2': () => setLens('weight'),
    '3': () => setLens('violations'),
    '4': () => setLens('slot'),
    '5': () => setLens('carry'),
    v: () => setViewAs((cur) => (cur === 'manager' ? 'engineer' : 'manager')),
    Escape: () => setFocusedDayKey(null),
  });

  const memberBySub = useMemo(
    () => new Map((state?.members ?? []).map((m) => [m.personSub, m])),
    [state?.members],
  );

  const pendingSwaps = useMemo(() => {
    if (!state) return [];
    const replied = new Set(state.replies.map((r) => r.swapId));
    return state.swaps.filter((s) => !replied.has(s.id));
  }, [state]);

  const todayItems: TodayItem[] = useMemo(() => {
    if (!state) return [];
    const items: TodayItem[] = [];

    // 1. Your next shift
    const myNext = state.effectiveShifts.find((s) => s.effectiveMemberSub === viewer.sub);
    if (myNext) {
      const dk = dateKey(myNext.day);
      items.push({
        id: `day:${dk}`,
        title: `Your next shift: ${dk} ${myNext.slot}`,
        meta: `${myNext.role} · ${shiftBurden(myNext.slot, myNext.role, state.dayWeights.get(dk) ?? 1).toFixed(1)} pts`,
        severity: 'info',
      });
    }

    // 2. Swap offers waiting for you (or pending swaps)
    const waitingForMe = pendingSwaps.filter((s) => s.toSub === viewer.sub);
    if (waitingForMe.length > 0) {
      const sh = state.effectiveShifts.find((s) => s.id === waitingForMe[0].shiftId);
      const dk = sh ? dateKey(sh.day) : dateKey(state.days[0]?.day ?? '');
      items.push({
        id: `day:${dk}`,
        title: `${waitingForMe.length} swap offer${waitingForMe.length === 1 ? '' : 's'} waiting for you`,
        meta: 'Open Swap post to accept or decline',
        severity: 'warn',
      });
    } else if (pendingSwaps.length > 0) {
      const sh = state.effectiveShifts.find((s) => s.id === pendingSwaps[0].shiftId);
      const dk = sh ? dateKey(sh.day) : dateKey(state.days[0]?.day ?? '');
      items.push({
        id: `day:${dk}`,
        title: `${pendingSwaps.length} pending swap${pendingSwaps.length === 1 ? '' : 's'} on the board`,
        meta: 'Rule-checked offers awaiting reply',
        severity: 'info',
      });
    }

    // 3. Unfilled shifts
    const unfilled = state.effectiveShifts.filter((s) => !s.effectiveMemberSub);
    if (unfilled.length > 0) {
      const dk = dateKey(unfilled[0].day);
      items.push({
        id: `day:${dk}`,
        title: `${unfilled.length} unfilled lantern${unfilled.length === 1 ? '' : 's'}`,
        meta: `First gap: ${dk} ${unfilled[0].slot} (${unfilled[0].role})`,
        severity: 'bad',
      });
    }

    // 4. Violations (hard or peak-double)
    if (state.violations.length > 0) {
      const firstV = state.violations[0];
      const sh = state.effectiveShifts.find((s) => s.id === firstV.shiftId);
      const dk = sh ? dateKey(sh.day) : dateKey(state.days[0]?.day ?? '');
      items.push({
        id: `day:${dk}`,
        title: `${state.violations.length} rule flag${state.violations.length === 1 ? '' : 's'} on glass`,
        meta: firstV.message,
        severity: firstV.hard ? 'bad' : 'warn',
      });
    }

    // 5. Burden spread
    if (state.ledger.length >= 2) {
      const high = state.ledger[0];
      const low = state.ledger[state.ledger.length - 1];
      const spread = Math.round((high.adjustedBurden - low.adjustedBurden) * 10) / 10;
      const peakDay = state.days.find((d) => d.weight >= 4.0) ?? state.days[0];
      items.push({
        id: `day:${dateKey(peakDay.day)}`,
        title: `Burden spread: ${spread.toFixed(1)} pts`,
        meta: `${high.member.personName} (${high.adjustedBurden.toFixed(1)}) vs ${low.member.personName} (${low.adjustedBurden.toFixed(1)})`,
        severity: spread > 25 ? 'warn' : 'ok',
      });
    }

    return items.slice(0, 5);
  }, [state, viewer.sub, pendingSwaps]);

  const focusedDay = useMemo(() => {
    if (!state || !focusedDayKey) return null;
    return state.days.find((d) => dateKey(d.day) === focusedDayKey) ?? null;
  }, [state, focusedDayKey]);

  const focusedShifts = useMemo(() => {
    if (!state || !focusedDayKey) return [];
    return state.effectiveShifts.filter((s) => dateKey(s.day) === focusedDayKey);
  }, [state, focusedDayKey]);

  const legendItems = useMemo(() => {
    if (lens === 'person' && state) {
      return state.members.slice(0, 6).map((m) => ({
        label: m.personName.split(' ')[0],
        color: memberColor(state.members, m.personSub),
      }));
    }
    if (lens === 'weight') {
      return [
        { label: 'Peak (≥40 pts)', color: '#b45309' },
        { label: 'Heavy (24–39)', color: '#d97706' },
        { label: 'Medium (12–23)', color: '#f59e0b' },
        { label: 'Light (<12)', color: '#fbbf24' },
      ];
    }
    if (lens === 'violations') {
      return [
        { label: 'Frost halo (flagged)', color: '#38bdf8' },
        { label: 'Clean shift', color: '#64748b' },
      ];
    }
    if (lens === 'slot') {
      return [
        { label: 'Day (8h × 1.0)', color: '#f59e0b' },
        { label: 'Evening (6h × 1.2)', color: '#c2410c' },
        { label: 'Night (10h × 1.5)', color: '#3b82f6' },
      ];
    }
    return [
      { label: 'Negative carry (lighter)', color: '#0284c7' },
      { label: 'Neutral carry', color: '#94a3b8' },
      { label: 'Positive carry (heavier)', color: '#b45309' },
    ];
  }, [lens, state]);

  return (
    <AppShell immersive>
      <DataState state={asyncState} isEmpty={(s) => !s.rota}>
        {(s) =>
          s.rota ? (
            <StagePage
              label="Lamplighter's lane"
              view={view}
              title={s.rota.name}
              meta={`${s.days.length} days · ${s.members.length} engineers · ${s.rota.status}`}
              breadcrumb={
                focusedDay
                  ? [
                      { label: 'Lane', onClick: () => setFocusedDayKey(null) },
                      { label: `${focusedDay.label} (${dateKey(focusedDay.day)})` },
                    ]
                  : [{ label: 'Lane' }]
              }
              topRight={
                <ViewToggle
                  value={view}
                  onChange={setView}
                  stageLabel="Lane"
                  listLabel="Grid"
                  glass={view === 'stage'}
                />
              }
              lenses={<LensBar lenses={LENSES} value={lens} onChange={(v) => setLens(v as LaneLens)} />}
              legend={<Legend title="Lantern key" items={legendItems} collapsible />}
              bottomRight={
                <ViewAsSwitch
                  options={[
                    { value: 'manager', label: 'Manager' },
                    { value: 'engineer', label: 'Engineer' },
                  ]}
                  value={viewAs}
                  onChange={(v) => setViewAs(v as 'manager' | 'engineer')}
                />
              }
              side={
                <TodayPanel
                  bare
                  items={todayItems}
                  activeId={focusedDayKey ? `day:${focusedDayKey}` : null}
                  onSelect={(item) => {
                    const dk = item.id.replace(/^day:/, '');
                    setFocusedDayKey(dk);
                  }}
                />
              }
              sideCount={todayItems.length}
              stage={
                <div className="relative h-full w-[calc(100%-var(--side-w,0px))]">
                  <LamplighterLane
                    days={s.days}
                    shifts={s.effectiveShifts}
                    members={s.members}
                    violations={s.violations}
                    pendingSwaps={pendingSwaps}
                    lens={lens}
                    viewAs={viewAs}
                    activeSub={viewer.sub}
                    focusedDayKey={focusedDayKey}
                    onSelectDay={(dk) => setFocusedDayKey(dk)}
                  />

                  {focusedDay && (
                    <FloatingPanel
                      className="absolute bottom-20 left-4 z-20 w-[min(360px,calc(100%-2rem))] p-4"
                      data-testid="day-inspector"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-fg">
                            {focusedDay.label} · {dateKey(focusedDay.day)}
                          </div>
                          <div className="text-xs text-muted">
                            Day weight {focusedDay.weight.toFixed(1)}×
                          </div>
                        </div>
                        <Button size="sm" variant="ghost" onClick={() => setFocusedDayKey(null)}>
                          Close
                        </Button>
                      </div>
                      <div className="mt-3 space-y-1.5 text-xs">
                        {focusedShifts.map((sh) => {
                          const holder = sh.effectiveMemberSub
                            ? memberBySub.get(sh.effectiveMemberSub)?.personName ?? sh.effectiveMemberSub
                            : 'Unfilled';
                          const pts = shiftBurden(sh.slot, sh.role, focusedDay.weight);
                          return (
                            <div
                              key={sh.id}
                              className="flex items-center justify-between rounded-md bg-surface/80 px-2.5 py-1.5"
                            >
                              <span className="capitalize text-muted">
                                {sh.slot} · {sh.role}
                              </span>
                              <span className="flex items-center gap-2 font-medium text-fg">
                                <span>{holder}</span>
                                {sh.swappedCount > 0 && <Badge tone="info">Swapped</Badge>}
                                <span className="font-mono text-muted">{pts.toFixed(1)}</span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => navigate('/swaps')}>
                          Swap post
                        </Button>
                        {isAdmin && (
                          <Button size="sm" variant="ghost" onClick={() => navigate('/desk')}>
                            Rota desk
                          </Button>
                        )}
                      </div>
                    </FloatingPanel>
                  )}
                </div>
              }
              list={
                <div className="space-y-6 p-4 md:p-6" data-testid="rota-grid-view">
                  <div>
                    <h2 className="mb-3 text-base font-semibold text-fg">Rota grid (effective holders)</h2>
                    <TableWrap>
                      <Table>
                        <thead>
                          <Tr>
                            <Th>Day</Th>
                            <Th>Label</Th>
                            <Th numeric>Weight</Th>
                            <Th>Slot</Th>
                            <Th>Role</Th>
                            <Th>Holder</Th>
                            <Th numeric>Burden</Th>
                          </Tr>
                        </thead>
                        <tbody>
                          {s.effectiveShifts.map((sh) => {
                            const dk = dateKey(sh.day);
                            const d = s.days.find((x) => dateKey(x.day) === dk);
                            const w = d?.weight ?? 1;
                            const holder = sh.effectiveMemberSub
                              ? memberBySub.get(sh.effectiveMemberSub)?.personName ?? sh.effectiveMemberSub
                              : 'Unfilled';
                            return (
                              <Tr key={sh.id} data-testid={`grid-shift-${sh.id}`}>
                                <Td className="font-mono">{dk}</Td>
                                <Td>{d?.label ?? ''}</Td>
                                <Td numeric>{w.toFixed(1)}×</Td>
                                <Td className="capitalize">{sh.slot}</Td>
                                <Td className="capitalize">{sh.role}</Td>
                                <Td>
                                  <span className="inline-flex items-center gap-2">
                                    <span>{holder}</span>
                                    {sh.swappedCount > 0 && <Badge tone="info">Swapped</Badge>}
                                    {!sh.effectiveMemberSub && <Badge tone="bad">Unfilled</Badge>}
                                  </span>
                                </Td>
                                <Td numeric>{shiftBurden(sh.slot, sh.role, w).toFixed(1)}</Td>
                              </Tr>
                            );
                          })}
                        </tbody>
                      </Table>
                    </TableWrap>
                  </div>

                  <div>
                    <h2 className="mb-3 text-base font-semibold text-fg">Burden ledger</h2>
                    <TableWrap>
                      <Table>
                        <thead>
                          <Tr>
                            <Th>Engineer</Th>
                            <Th>Level</Th>
                            <Th numeric>Shifts</Th>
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
                              <Td numeric>{row.member.carry > 0 ? `+${row.member.carry}` : row.member.carry}</Td>
                              <Td numeric>{row.burden.toFixed(1)}</Td>
                              <Td numeric>{row.adjustedBurden.toFixed(1)}</Td>
                              <Td numeric>{row.nextCarry > 0 ? `+${row.nextCarry.toFixed(1)}` : row.nextCarry.toFixed(1)}</Td>
                            </Tr>
                          ))}
                        </tbody>
                      </Table>
                    </TableWrap>
                  </div>
                </div>
              }
            />
          ) : null
        }
      </DataState>
    </AppShell>
  );
}
