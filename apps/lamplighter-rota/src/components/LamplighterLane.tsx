import { useMemo } from 'react';
import { useReducedMotion, useThemeColors } from '@x10/shared/ui';

import { dateKey, shiftBurden, type EffectiveShift, type Violation } from '../domain/rules';
import type { HolidayDay, Member, Swap } from '../model';

export type LaneLens = 'person' | 'weight' | 'violations' | 'slot' | 'carry';

export interface LamplighterLaneProps {
  days: HolidayDay[];
  shifts: EffectiveShift[];
  members: Member[];
  violations: Violation[];
  pendingSwaps: Swap[];
  lens: LaneLens;
  viewAs: 'manager' | 'engineer';
  activeSub: string;
  focusedDayKey: string | null;
  onSelectDay: (dayKey: string) => void;
}

const PERSON_PALETTE = [
  '#d97706', // amber
  '#0284c7', // sky
  '#7c3aed', // violet
  '#0d9488', // teal
  '#c2410c', // rust
  '#4f46e5', // indigo
  '#b45309', // ochre
  '#2563eb', // cobalt
  '#9333ea', // plum
];

export function memberColor(members: Member[], sub: string | null): string {
  if (!sub) return 'transparent';
  const idx = members.findIndex((m) => m.personSub === sub);
  if (idx < 0) return '#94a3b8';
  return PERSON_PALETTE[idx % PERSON_PALETTE.length];
}

export function LamplighterLane({
  days,
  shifts,
  members,
  violations,
  pendingSwaps,
  lens,
  viewAs,
  activeSub,
  focusedDayKey,
  onSelectDay,
}: LamplighterLaneProps) {
  const reducedMotion = useReducedMotion();
  const colors = useThemeColors();
  const isDark = colors.dark;

  const shiftsByDay = useMemo(() => {
    const map = new Map<string, EffectiveShift[]>();
    for (const sh of shifts) {
      const k = dateKey(sh.day);
      const list = map.get(k) ?? [];
      list.push(sh);
      map.set(k, list);
    }
    return map;
  }, [shifts]);

  const violationShiftIds = useMemo(() => new Set(violations.map((v) => v.shiftId)), [violations]);
  const pendingSwapShiftIds = useMemo(() => new Set(pendingSwaps.map((s) => s.shiftId)), [pendingSwaps]);
  const memberBySub = useMemo(() => new Map(members.map((m) => [m.personSub, m])), [members]);

  const skyTop = isDark ? '#0b1020' : '#dce6f2';
  const skyMid = isDark ? '#151e34' : '#edf2f7';
  const skyHorizon = isDark ? '#24293d' : '#f8f5ef';
  const snowFar = isDark ? '#1a2234' : '#e6ecf2';
  const snowNear = isDark ? '#121826' : '#f4f6f9';
  const roadFill = isDark ? '#1e2638' : '#dde4ec';
  const postStroke = isDark ? '#94a3b8' : '#334155';
  const labelFill = isDark ? '#cbd5e1' : '#334155';
  const mutedFill = isDark ? '#64748b' : '#64748b';

  const getBandColor = (sh: EffectiveShift, dayWeight: number): string => {
    if (!sh.effectiveMemberSub) return isDark ? '#1e293b' : '#cbd5e1';
    if (lens === 'person') return memberColor(members, sh.effectiveMemberSub);
    if (lens === 'weight') {
      const b = shiftBurden(sh.slot, sh.role, dayWeight);
      if (b >= 40) return '#b45309';
      if (b >= 24) return '#d97706';
      if (b >= 12) return '#f59e0b';
      return '#fbbf24';
    }
    if (lens === 'violations') {
      if (violationShiftIds.has(sh.id)) return '#38bdf8';
      return isDark ? '#334155' : '#94a3b8';
    }
    if (lens === 'slot') {
      if (sh.slot === 'day') return '#f59e0b';
      if (sh.slot === 'evening') return '#c2410c';
      return '#3b82f6';
    }
    // carry lens
    const m = memberBySub.get(sh.effectiveMemberSub);
    if (!m) return '#94a3b8';
    if (m.carry <= -3) return '#0284c7';
    if (m.carry < 0) return '#38bdf8';
    if (m.carry === 0) return '#94a3b8';
    if (m.carry < 5) return '#f59e0b';
    return '#b45309';
  };

  // Layout 21 posts along a gentle receding S-curve perspective lane
  const count = Math.max(1, days.length);

  return (
    <div
      className="relative h-full w-full select-none overflow-hidden"
      data-testid="lamplighter-lane"
    >
      <svg
        viewBox="0 0 1120 640"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        role="img"
        aria-label="Lamplighter's lane showing 21 holiday on-call days as glowing street lamps"
      >
        <defs>
          <linearGradient id="lane-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyTop} />
            <stop offset="62%" stopColor={skyMid} />
            <stop offset="100%" stopColor={skyHorizon} />
          </linearGradient>
          <linearGradient id="lane-snow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={snowFar} />
            <stop offset="100%" stopColor={snowNear} />
          </linearGradient>
          <radialGradient id="lamp-pool" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity={isDark ? 0.42 : 0.32} />
            <stop offset="65%" stopColor="#f59e0b" stopOpacity={isDark ? 0.14 : 0.1} />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="frost-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Winter sky */}
        <rect x="0" y="0" width="1120" height="390" fill="url(#lane-sky)" />

        {/* Subtle stars in dark mode */}
        {isDark &&
          Array.from({ length: 28 }, (_, i) => {
            const sx = ((i * 197 + 43) % 1060) + 30;
            const sy = ((i * 89 + 19) % 210) + 20;
            const r = i % 3 === 0 ? 1.4 : 0.9;
            return <circle key={i} cx={sx} cy={sy} r={r} fill="#e2e8f0" opacity={0.45 + (i % 4) * 0.12} />;
          })}

        {/* Distant winter ridge */}
        <path
          d="M0 365 Q 210 330 430 355 T 840 345 T 1120 360 L 1120 410 L 0 410 Z"
          fill={isDark ? '#141c2e' : '#cfdbe7'}
        />

        {/* Snowy ground */}
        <rect x="0" y="375" width="1120" height="265" fill="url(#lane-snow)" />

        {/* Perspective snowy lane path */}
        <path
          d="M 480 375 L 620 375 L 1060 640 L 40 640 Z"
          fill={roadFill}
          opacity={0.78}
        />

        {/* Lamp posts: back row (days 10..20) and front row (days 0..9) for crisp depth */}
        {days.map((day, idx) => {
          const dk = dateKey(day.day);
          const dayShifts = shiftsByDay.get(dk) ?? [];
          const totalBurden = dayShifts.reduce(
            (sum, s) => sum + (s.effectiveMemberSub ? shiftBurden(s.slot, s.role, day.weight) : 0),
            0,
          );
          const isFocused = focusedDayKey === dk;
          const isPeak = day.weight >= 3.0;

          // Distribute 21 posts cleanly across the lane width with gentle perspective arc
          const t = count > 1 ? idx / (count - 1) : 0.5;
          const x = 72 + t * 960;
          const baseY = 535 - Math.sin(t * Math.PI) * 58;
          const postH = 95 + day.weight * 48; // 1.0 -> 143px, 4.0 -> 287px
          const topY = baseY - postH;

          const primaryShifts = dayShifts.filter((s) => s.role === 'primary');
          const secondaryShifts = dayShifts.filter((s) => s.role === 'secondary');

          const hasMyLamp =
            viewAs === 'engineer' && dayShifts.some((s) => s.effectiveMemberSub === activeSub);
          const hasSwapGlow =
            viewAs === 'engineer' &&
            dayShifts.some((s) => pendingSwapShiftIds.has(s.id));
          const hasViolation = dayShifts.some((s) => violationShiftIds.has(s.id));
          const hasUnfilled = dayShifts.some((s) => !s.effectiveMemberSub);

          const poolRx = 18 + Math.min(44, totalBurden * 0.24);
          const poolRy = 7 + Math.min(16, totalBurden * 0.08);

          const renderLantern = (
            cx: number,
            cy: number,
            list: EffectiveShift[],
            roleLabel: string,
          ) => {
            const ordered: Array<'day' | 'evening' | 'night'> = ['day', 'evening', 'night'];
            const w = 14;
            const bandH = 8;
            const totalH = bandH * 3;
            const x0 = cx - w / 2;
            const y0 = cy;
            const anyMine =
              viewAs === 'engineer' && list.some((s) => s.effectiveMemberSub === activeSub);
            const anyViol = list.some((s) => violationShiftIds.has(s.id));
            const anySwap = list.some((s) => pendingSwapShiftIds.has(s.id));
            const anyUnfilled = list.some((s) => !s.effectiveMemberSub);

            return (
              <g key={roleLabel}>
                {/* Frost halo for rule violation */}
                {anyViol && (
                  <circle cx={cx} cy={y0 + totalH / 2} r={18} fill="url(#frost-halo)" />
                )}
                {/* Swap offer glow */}
                {anySwap && viewAs === 'engineer' && (
                  <rect
                    x={x0 - 3}
                    y={y0 - 3}
                    width={w + 6}
                    height={totalH + 6}
                    rx={4}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth={1.8}
                    strokeDasharray="3 2"
                  />
                )}
                {/* Lantern cap */}
                <path d={`M ${x0 - 2} ${y0} L ${cx} ${y0 - 5} L ${x0 + w + 2} ${y0} Z`} fill={postStroke} />
                {/* 3 glass bands: day, evening, night */}
                {ordered.map((slot, bi) => {
                  const sh = list.find((s) => s.slot === slot);
                  const fill = sh ? getBandColor(sh, day.weight) : 'transparent';
                  const b = sh && sh.effectiveMemberSub ? shiftBurden(sh.slot, sh.role, day.weight) : 0;
                  const flameR = b > 0 ? Math.min(3.2, 1.1 + b * 0.045) : 0;
                  return (
                    <g key={slot}>
                      <rect
                        x={x0}
                        y={y0 + bi * bandH}
                        width={w}
                        height={bandH}
                        fill={fill}
                        opacity={sh?.effectiveMemberSub ? 0.92 : 0.35}
                        stroke={anyMine ? '#fbbf24' : postStroke}
                        strokeWidth={anyMine ? 1.2 : 0.6}
                      />
                      {flameR > 0 && (
                        <circle
                          cx={cx}
                          cy={y0 + bi * bandH + bandH / 2}
                          r={flameR}
                          fill="#fef3c7"
                          opacity={0.85}
                        />
                      )}
                    </g>
                  );
                })}
                {/* Unfilled indicator */}
                {anyUnfilled && (
                  <rect
                    x={x0 - 1}
                    y={y0 - 1}
                    width={w + 2}
                    height={totalH + 2}
                    fill="none"
                    stroke={isDark ? '#f8fafc' : '#0f172a'}
                    strokeWidth={1.2}
                    strokeDasharray="2 2"
                  />
                )}
              </g>
            );
          };

          return (
            <g
              key={day.id}
              data-testid={`lamp-post-${dk}`}
              role="button"
              tabIndex={0}
              aria-label={`${day.label} ${dk}, weight ${day.weight.toFixed(1)}, total burden ${totalBurden.toFixed(1)}${hasViolation ? ', violation' : ''}${hasUnfilled ? ', unfilled shift' : ''}`}
              className="cursor-pointer outline-none"
              onClick={() => onSelectDay(dk)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDay(dk);
                }
              }}
            >
              {/* Ground pool of light */}
              <ellipse cx={x} cy={baseY + 4} rx={poolRx} ry={poolRy} fill="url(#lamp-pool)" />

              {/* Focus ring */}
              {isFocused && (
                <ellipse
                  cx={x}
                  cy={baseY + 4}
                  rx={poolRx + 6}
                  ry={poolRy + 4}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth={2}
                />
              )}

              {/* Wrought-iron post */}
              <line
                x1={x}
                y1={baseY}
                x2={x}
                y2={topY}
                stroke={isFocused || hasMyLamp ? '#f59e0b' : postStroke}
                strokeWidth={isPeak ? 3.2 : 2.2}
                strokeLinecap="round"
              />
              {/* Post plinth */}
              <rect x={x - 4} y={baseY - 6} width={8} height={7} rx={1.5} fill={postStroke} />

              {/* Crossbar arm holding primary (left) and secondary (right) lanterns */}
              <line
                x1={x - 14}
                y1={topY + 6}
                x2={x + 14}
                y2={topY + 6}
                stroke={postStroke}
                strokeWidth={1.8}
              />

              {renderLantern(x - 12, topY + 10, primaryShifts, 'primary')}
              {renderLantern(x + 12, topY + 10, secondaryShifts, 'secondary')}

              {/* Swap glow beacon */}
              {hasSwapGlow && (
                <circle
                  cx={x}
                  cy={topY - 6}
                  r={3.5}
                  fill="#f59e0b"
                  className={reducedMotion ? undefined : 'animate-pulse'}
                />
              )}

              {/* Day label on ground */}
              <text
                x={x}
                y={baseY + 22}
                textAnchor="middle"
                fontSize={isPeak || isFocused ? 11 : 9.5}
                fontWeight={isPeak || isFocused ? 700 : 500}
                fill={isPeak || isFocused ? '#d97706' : labelFill}
              >
                {dk.slice(5)}
              </text>
              {(isPeak || isFocused) && (
                <text
                  x={x}
                  y={baseY + 35}
                  textAnchor="middle"
                  fontSize={9}
                  fill={mutedFill}
                >
                  {day.weight.toFixed(1)}×
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
