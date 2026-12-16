import type { CSSProperties, Ref } from 'react';
import { formatNumber } from '@/lib/client-utils';
import {
  formatGlance,
  getMacroStatus,
  type MacroKey,
  type MacroStatus,
  type MacroTotals,
} from '@/lib/macros';
import type { DailyTargets } from '@/lib/types';
import { Amount } from './ui/amount';
import styles from './Waterline.module.css';

interface WaterlineProps {
  totals: MacroTotals;
  targets: DailyTargets;
  /** False before the log loads, when the totals aren't known yet */
  known: boolean;
  waterlineRef: Ref<HTMLElement>;
  compactRef: Ref<HTMLDivElement>;
  onExpand: () => void;
}

interface Macro {
  key: MacroKey;
  name: string;
  /** What the limit line means, shown once for limits and once for the goal */
  label: string;
  unit: string;
  format: (n: number) => string;
  className: string;
}

const MACROS: Macro[] = [
  {
    key: 'netCarbsGrams',
    name: 'Net carbs',
    label: 'Daily limit',
    unit: 'g',
    format: formatNumber,
    className: styles.lead,
  },
  {
    key: 'calories',
    name: 'Calories',
    label: '',
    unit: '',
    format: formatNumber,
    className: '',
  },
  {
    key: 'fatGrams',
    name: 'Fat',
    label: '',
    unit: 'g',
    format: formatGlance,
    className: '',
  },
  {
    key: 'proteinGrams',
    name: 'Protein',
    label: 'Goal',
    unit: 'g',
    format: formatGlance,
    className: styles.goal,
  },
];

const UNKNOWN = '–';

function getCompactLabel(
  key: MacroKey,
  state: MacroStatus['state'] | ''
): string {
  if (key === 'calories') return `cal ${state}`;
  if (key === 'fatGrams') return `fat ${state}`;
  return state === 'past goal' ? state : `protein ${state}`;
}

/** Net carbs, calories, fat and protein as levels against one limit line. */
export function Waterline({
  totals,
  targets,
  known,
  waterlineRef,
  compactRef,
  onExpand,
}: WaterlineProps) {
  const macros = MACROS.map((macro) => {
    const status = getMacroStatus(macro.key, totals, targets);
    const amount = known ? macro.format(status.amount) : UNKNOWN;
    return {
      ...macro,
      status,
      // "left" or "over" would be a claim about numbers we don't have
      state: known ? status.state : ('' as const),
      amount,
      eaten: known ? macro.format(status.eaten) : UNKNOWN,
      isLead: macro.key === 'netCarbsGrams',
      // Three digits before the decimal need a smaller size
      isLong: amount.split('.')[0].length > 2 || undefined,
      attributes: {
        'data-state': status.state,
        'data-empty': status.eaten === 0 || undefined,
        'data-decimal': amount.includes('.') || undefined,
        // Only a limit can overflow. A goal stops at the line once reached.
        style: {
          '--ratio': status.state === 'past goal' ? 1 : status.ratio,
        } as CSSProperties,
      },
    };
  });

  return (
    <section
      ref={waterlineRef}
      aria-label="Daily macros"
      className={styles.waterline}
    >
      <div className={styles.levels}>
        {macros.map((m) => {
          const content = (
            <>
              <span className={styles.label}>{m.label}</span>
              <div
                className={styles.number}
                data-long={m.isLead ? m.isLong : undefined}
              >
                <b>
                  <Amount
                    text={m.amount}
                    unit={m.isLead || !known ? '' : m.unit}
                  />
                </b>
                <span>
                  {m.isLead
                    ? `g net carbs ${m.state}`
                    : m.state === 'past goal'
                      ? 'past'
                      : m.state}
                </span>
              </div>
              <div className={styles.eaten}>
                {m.isLead ? (
                  `${known ? `${m.eaten} of ` : ''}${formatNumber(targets[m.key])}g ${known ? 'eaten' : 'a day'}`
                ) : (
                  <>
                    <b>{m.name}</b>
                    {m.eaten}
                    {known && m.unit}
                  </>
                )}
              </div>
            </>
          );
          return (
            <div
              key={m.key}
              className={`${styles.level} ${m.className}`}
              {...m.attributes}
            >
              <div className={styles.layer}>{content}</div>
              <div
                className={`${styles.layer} ${styles.water}`}
                aria-hidden="true"
              >
                <i className={styles.lip} />
                {content}
              </div>
              <div className={styles.mark} />
            </div>
          );
        })}
      </div>

      {/* Repeats the levels, so it is hidden from screen readers */}
      <div
        ref={compactRef}
        className={styles.compact}
        aria-hidden="true"
        onClick={onExpand}
      >
        {macros.map((m) => (
          <div
            key={m.key}
            className={`${styles.cell} ${m.className}`}
            {...m.attributes}
            data-long={m.isLead ? m.isLong : undefined}
          >
            <b>
              <Amount text={m.amount} unit={known ? m.unit : ''} />
            </b>
            <span>
              {m.isLead ? (
                <>
                  net carbs
                  <br />
                  {m.state}
                </>
              ) : (
                getCompactLabel(m.key, m.state)
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
