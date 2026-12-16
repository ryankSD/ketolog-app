'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { getLast7DayOptions } from '@/lib/client-utils';
import { getRecentHour, toClock, toTimeValue } from '@/lib/clock';
import { FIELD_BOX, FIELD_LABEL, FIELD_VALUE } from './field';

interface DateTimeFieldsProps {
  /** Local date and time, "2026-12-15T13:05" */
  value: string;
  onChange: (value: string) => void;
  /** One more field to share the row */
  children?: ReactNode;
}

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

function formatDate(date: string): string {
  const day = getLast7DayOptions().find((d) => d.key === date);
  if (day?.isToday) return 'Today';
  if (day?.isYesterday) return 'Yesterday';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
}

function Choice({
  selected,
  label,
  onClick,
  children,
}: {
  selected: boolean;
  label?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-12 rounded-control font-semibold transition-colors duration-100 ${
        selected
          ? 'bg-accent text-on-accent'
          : 'bg-field text-ink active:bg-line'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * A date and a time, each with its own picker. Time opens hours and minutes to
 * tap: an hour alone gives the top of that hour, and a minute closes it.
 */
export function DateTimeFields({
  value,
  onChange,
  children,
}: DateTimeFieldsProps) {
  const [date, time] = value.split('T');
  const { hour, hour12, minute, isPm } = toClock(time);
  const [isPicking, setIsPicking] = useState(false);
  const timeButton = useRef<HTMLButtonElement>(null);
  const pickerId = useId();

  const setTime = (nextHour: number, nextMinute: number) =>
    onChange(`${date}T${toTimeValue(nextHour, nextMinute)}`);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <label className={`${FIELD_BOX} relative`}>
          <span className={FIELD_LABEL}>Date</span>
          <span aria-hidden="true" className={FIELD_VALUE}>
            {formatDate(date)}
          </span>
          {/* The browser's own date picker, behind friendlier text */}
          <input
            type="date"
            required
            value={date}
            onChange={(e) => {
              if (e.target.value) onChange(`${e.target.value}T${time}`);
            }}
            onClick={(e) => e.currentTarget.showPicker?.()}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>

        <button
          ref={timeButton}
          type="button"
          aria-expanded={isPicking}
          aria-controls={pickerId}
          onClick={() => setIsPicking(!isPicking)}
          className={`${FIELD_BOX} whitespace-nowrap ${isPicking ? 'border-accent' : ''}`}
        >
          <span className={FIELD_LABEL}>Time</span>
          <span className={FIELD_VALUE}>
            {hour12}:{String(minute).padStart(2, '0')} {isPm ? 'PM' : 'AM'}
          </span>
        </button>

        {children}
      </div>

      {isPicking && (
        <div
          id={pickerId}
          role="group"
          aria-label="Set the time"
          className="space-y-3 rounded-panel bg-surface p-2.5"
        >
          <div role="group" aria-label="Hour" className="grid grid-cols-6 gap-1.5">
            {HOURS.map((h) => (
              <Choice
                key={h}
                label={`${h} o’clock`}
                selected={h === hour12}
                onClick={() => setTime(getRecentHour(h, date, isPm), 0)}
              >
                {h}
              </Choice>
            ))}
          </div>
          <div
            role="group"
            aria-label="Minutes"
            className="grid grid-cols-6 gap-1.5"
          >
            {MINUTES.map((m) => (
              <Choice
                key={m}
                label={`${m} minutes`}
                selected={m === minute}
                onClick={() => {
                  setTime(hour, m);
                  setIsPicking(false);
                  timeButton.current?.focus();
                }}
              >
                :{String(m).padStart(2, '0')}
              </Choice>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_1fr_1.6fr] gap-1.5">
            <Choice selected={!isPm} onClick={() => setTime(hour % 12, minute)}>
              AM
            </Choice>
            <Choice
              selected={isPm}
              onClick={() => setTime((hour % 12) + 12, minute)}
            >
              PM
            </Choice>
            <input
              type="time"
              aria-label="Exact time"
              value={time}
              onChange={(e) => {
                if (e.target.value) onChange(`${date}T${e.target.value}`);
              }}
              className="min-h-12 min-w-0 rounded-control border-[1.5px] border-line bg-field px-2.5 text-ink focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
