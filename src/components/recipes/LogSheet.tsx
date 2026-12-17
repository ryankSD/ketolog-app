'use client';

import { useState } from 'react';
import { formatNumber, inferMealTypeForDate } from '@/lib/client-utils';
import { addDays, dayName, describeWhen, hasMealStarted, toDayKey } from '@/lib/leftovers';
import { getNetCarbs, getRecipeTotals } from '@/lib/recipe-math';
import type { Plan, Recipe } from '@/lib/recipe-types';
import { MEAL_LABELS, MEAL_TYPES, type MealType } from '@/lib/types';
import { Button } from '../ui/button';
import { NumberField, SelectField } from '../ui/field';
import { Sheet, SheetBody, SheetFooter } from '../ui/sheet';

export interface LogEntry {
  servings: number;
  day: string;
  meal: MealType;
  /** As the button said: Schedule rather than Log */
  later: boolean;
}

/** Three days back to six ahead: "Tue, Dec 15", "Yesterday", "Saturday" */
function dayOptions(now: Date): Array<{ key: string; label: string }> {
  const today = toDayKey(now);
  return Array.from({ length: 10 }, (_, i) => {
    const key = addDays(today, i - 3);
    return { key, label: dayName(key, now) };
  });
}

interface LogSheetProps {
  recipe: Recipe;
  /** Such as "2½ servings left" or "Makes 4 servings" */
  note: string;
  /** Set when changing a scheduled serving, which can also have no day */
  plan?: Plan;
  start: number;
  onSave: (entry: LogEntry) => void;
  onUnschedule: () => void;
  onClose: () => void;
}

/**
 * One form for food eaten now, eaten earlier, or planned for later. The day
 * and meal decide whether it is logged or scheduled, and the button says so.
 */
export function LogSheet({ recipe, note, plan, start, onSave, onUnschedule, onClose }: LogSheetProps) {
  const [now] = useState(() => new Date());
  const [servings, setServings] = useState(plan?.servings ?? start);
  const [day, setDay] = useState(plan?.day ?? toDayKey(now));
  const [meal, setMeal] = useState<MealType>(plan?.meal ?? inferMealTypeForDate(now));
  const noDay = day === '';
  const later = !noDay && !hasMealStarted(day, meal, now);
  const { perPortion, missing } = getRecipeTotals(recipe);
  const label = noDay ? 'Save' : later ? 'Schedule' : 'Log';

  return (
    <Sheet title={recipe.title} description={note} onClose={onClose}>
      <SheetBody>
        <div className="mt-2 grid grid-cols-[1fr_1.35fr_1.35fr] gap-2">
          <NumberField label="Servings" value={servings} onChange={setServings} />
          <SelectField label="Day" value={day} onChange={(e) => setDay(e.target.value)}>
            {plan && <option value="">No day</option>}
            {dayOptions(now).map(({ key, label: text }) => (
              <option key={key} value={key}>{text}</option>
            ))}
          </SelectField>
          <SelectField
            label="Meal"
            value={meal}
            disabled={noDay}
            onChange={(e) => setMeal(e.target.value as MealType)}
          >
            {MEAL_TYPES.map((m) => (
              <option key={m} value={m}>{MEAL_LABELS[m]}</option>
            ))}
          </SelectField>
        </div>
        <p className="mt-3 text-meta">
          <b>{formatNumber(getNetCarbs(perPortion) * servings)}g</b> net carbs,{' '}
          <b>{formatNumber(Math.round(perPortion.calories * servings))}</b> calories
        </p>
        {missing.length > 0 && (
          <p className="mt-1 text-meta font-semibold text-danger">
            Not counted: {missing.join(', ')}. With no nutrition for{' '}
            {missing.length === 1 ? 'it' : 'them'}, these numbers are low.
          </p>
        )}
        <p className="mt-1 min-h-10 text-meta text-ink-muted">
          {noDay
            ? `Takes it off your schedule.${plan?.batchId ? ' It stays in your leftovers.' : ''}`
            : later
              ? `Puts it on your schedule for ${describeWhen(day, meal, now).replace(/^(Today|Tomorrow)/, (w) => w.toLowerCase())}. It counts once you say you ate it.`
              : 'Counts toward your day right away.'}
        </p>
      </SheetBody>
      <SheetFooter>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button
          className="flex-1"
          disabled={!noDay && !(servings > 0)}
          onClick={() => (noDay ? onUnschedule() : onSave({ servings, day, meal, later }))}
        >
          {label}
        </Button>
      </SheetFooter>
    </Sheet>
  );
}

interface QuestionSheetProps {
  title: string;
  note: string;
  yes: string;
  no: string;
  /** Asks for a number of servings with the answer */
  servings?: number;
  onAnswer: (yes: boolean, servings?: number) => void;
  onClose: () => void;
}

/** One question after logging, such as "Save the other 3 servings?" */
export function QuestionSheet({ title, note, yes, no, servings, onAnswer, onClose }: QuestionSheetProps) {
  const [amount, setAmount] = useState(servings ?? 0);
  return (
    <Sheet title={title} description={note} onClose={onClose}>
      <SheetBody>
        {servings !== undefined && (
          <div className="mt-2">
            <NumberField label="Servings to save" value={amount} onChange={setAmount} />
            <p className="mt-1.5 text-meta text-ink-muted">
              Change it if someone else ate some, or it was a double batch.
            </p>
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={() => onAnswer(false)}>{no}</Button>
          <Button disabled={servings !== undefined && !(amount > 0)} onClick={() => onAnswer(true, amount)}>
            {yes}
          </Button>
        </div>
      </SheetBody>
    </Sheet>
  );
}

/** Asked when the chat box can't tell whether food was eaten or wanted. */
export function AskSheet({ text, onAte, onMake, onClose }: { text: string; onAte: () => void; onMake: () => void; onClose: () => void }) {
  return (
    <Sheet title="Did you eat this, or want to make it?" description={`“${text}”`} onClose={onClose}>
      <SheetBody>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={onMake}>Make it</Button>
          <Button onClick={onAte}>I ate it</Button>
        </div>
      </SheetBody>
    </Sheet>
  );
}
