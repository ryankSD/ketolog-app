'use client';

import { formatNumber } from '@/lib/client-utils';
import type { DailyTargets } from '@/lib/types';

interface MacroDashboardProps {
  consumed: {
    calories: number;
    fatGrams: number;
    proteinGrams: number;
    netCarbsGrams: number;
  };
  targets: DailyTargets;
}

type TrafficLight = 'green' | 'yellow' | 'red';

interface MetricCardProps {
  label: string;
  unit: string;
  consumed: number;
  target: number;
  warningAtPct: number;
  stopAtPct: number;
}

function getTrafficLight(
  rawPct: number,
  warningAtPct: number,
  stopAtPct: number
): TrafficLight {
  if (rawPct >= stopAtPct) return 'red';
  if (rawPct >= warningAtPct) return 'yellow';
  return 'green';
}

const STATUS_STYLES: Record<
  TrafficLight,
  { text: string; bar: string; consumedText: string }
> = {
  green: {
    text: 'text-green-400',
    bar: 'bg-green-500',
    consumedText: 'text-zinc-200',
  },
  yellow: {
    text: 'text-yellow-400',
    bar: 'bg-yellow-400',
    consumedText: 'text-yellow-200',
  },
  red: {
    text: 'text-red-400',
    bar: 'bg-red-500',
    consumedText: 'text-red-300',
  },
};

function MetricCard({
  label,
  unit,
  consumed,
  target,
  warningAtPct,
  stopAtPct,
}: MetricCardProps) {
  const remaining = Math.round((target - consumed) * 10) / 10;
  const isOver = remaining < 0;
  const rawPct =
    target > 0 ? (consumed / target) * 100 : consumed > 0 ? 100 : 0;
  const clampedPct = Math.min(100, Math.max(0, rawPct));

  const status = getTrafficLight(rawPct, warningAtPct, stopAtPct);
  const styles = STATUS_STYLES[status];

  return (
    <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/90 p-2.5 sm:p-3 shadow-sm">
      {/* Clean macro label only */}
      <div className="truncate text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
        {label}
      </div>

      {/* Prominent Remaining / Over indicator */}
      <div className="mt-1 flex items-baseline gap-1">
        <span
          className={`text-base sm:text-xl font-bold tabular-nums leading-tight ${styles.text}`}
        >
          {isOver ? '+' : ''}
          {formatNumber(isOver ? Math.abs(remaining) : remaining)}
          {unit}
        </span>
        <span className="text-[10px] text-zinc-500">
          {unit ? (isOver ? 'over' : 'left') : isOver ? 'cal over' : 'cal left'}
        </span>
      </div>

      {/* Moving consumed label aligned with the progress bar fill */}
      <div className="relative mt-2.5 h-3.5 w-full">
        <span
          className={`absolute top-0 whitespace-nowrap text-[10px] font-semibold tabular-nums leading-none transition-all duration-300 ${styles.consumedText}`}
          style={{
            left: `${clampedPct}%`,
            transform: `translateX(-${clampedPct}%)`,
          }}
        >
          {formatNumber(consumed)}
          {unit}
        </span>
      </div>

      {/* Progress bar */}
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${styles.bar}`}
          style={{ width: `${clampedPct}%` }}
        />
      </div>

      {/* Total target aligned to right edge of bar in gray */}
      <div className="mt-1 text-right text-[10px] font-medium tabular-nums leading-none text-zinc-500">
        {formatNumber(target)}
        {unit}
      </div>
    </div>
  );
}

export function MacroDashboard({ consumed, targets }: MacroDashboardProps) {
  return (
    <section
      aria-label="Daily macro summary"
      className="mx-auto max-w-2xl px-3 pb-3 pt-2 sm:px-4"
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
        <MetricCard
          label="Calories"
          unit=""
          consumed={consumed.calories}
          target={targets.calories}
          warningAtPct={85}
          stopAtPct={100}
        />
        <MetricCard
          label="Fat"
          unit="g"
          consumed={consumed.fatGrams}
          target={targets.fatGrams}
          warningAtPct={85}
          stopAtPct={100}
        />
        <MetricCard
          label="Protein"
          unit="g"
          consumed={consumed.proteinGrams}
          target={targets.proteinGrams}
          warningAtPct={100}
          stopAtPct={130}
        />
        <MetricCard
          label="Net Carbs"
          unit="g"
          consumed={consumed.netCarbsGrams}
          target={targets.netCarbsGrams}
          warningAtPct={80}
          stopAtPct={100}
        />
      </div>
    </section>
  );
}
