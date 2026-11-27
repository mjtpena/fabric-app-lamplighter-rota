import { AppShell } from '@x10/shared/runtime';
import { Callout, PageHeader, Section, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import {
  MAX_CONSECUTIVE_DAYS,
  MIN_REST_H,
  PEAK_WEIGHT_THRESHOLD,
  ROLE_FACTOR,
  SLOT_FACTOR,
  SLOT_HOURS,
  SOLVER_MAX_ITERATIONS,
} from '../domain/config';

export function AboutPage() {
  return (
    <AppShell>
      <PageHeader title="About Lamplighter Rota" meta="Fair holiday on-call scheduling" />
      <div className="space-y-8 max-w-3xl">
        <Section title="What it solves">
          <p className="text-sm text-muted leading-relaxed">
            Lamplighter Rota replaces ad-hoc holiday chat threads with a multi-year burden-point ledger.
            A deterministic solver spreads peak holiday shifts fairly, every swap is checked against rest
            and leave rules before it can be offered, and accepted swaps replay onto the rota without
            editing the manager&apos;s shift rows.
          </p>
        </Section>

        <Section title="Rules and thresholds">
          <TableWrap>
            <Table>
              <thead>
                <Tr>
                  <Th>Rule</Th>
                  <Th>Threshold / Formula</Th>
                </Tr>
              </thead>
              <tbody>
                <Tr>
                  <Td>Burden score</Td>
                  <Td className="font-mono text-xs">
                    slotHours ({SLOT_HOURS.day}/{SLOT_HOURS.evening}/{SLOT_HOURS.night}h) × dayWeight × slotFactor ({SLOT_FACTOR.day}/{SLOT_FACTOR.evening}/{SLOT_FACTOR.night}) × roleFactor ({ROLE_FACTOR.primary}/{ROLE_FACTOR.secondary})
                  </Td>
                </Tr>
                <Tr>
                  <Td>Daily rest minimum</Td>
                  <Td className="font-mono text-xs">{MIN_REST_H} hours (EU Working Time Directive 2003/88/EC Art. 3)</Td>
                </Tr>
                <Tr>
                  <Td>Max consecutive days</Td>
                  <Td className="font-mono text-xs">{MAX_CONSECUTIVE_DAYS} days</Td>
                </Tr>
                <Tr>
                  <Td>Peak day threshold</Td>
                  <Td className="font-mono text-xs">weight ≥ {PEAK_WEIGHT_THRESHOLD.toFixed(1)} (max 1 per engineer unless unavoidable)</Td>
                </Tr>
                <Tr>
                  <Td>Solver pair-swap budget</Td>
                  <Td className="font-mono text-xs">{SOLVER_MAX_ITERATIONS} iterations minimizing variance of (burden − carry)</Td>
                </Tr>
              </tbody>
            </Table>
          </TableWrap>
        </Section>

        <Callout tone="info" title="Process support notice">
          Lamplighter Rota supports fair on-call scheduling and rest-period checks; it is not legal,
          HR, or labour-law compliance advice.
        </Callout>
      </div>
    </AppShell>
  );
}
