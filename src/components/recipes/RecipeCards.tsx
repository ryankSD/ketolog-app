'use client';

import { ChevronDown, ChevronRight, ChevronUp, Pencil, Share2, Star, Trash2 } from 'lucide-react';
import { formatNumber } from '@/lib/client-utils';
import { describePlan, formatServings } from '@/lib/leftovers';
import { getNetCarbs, getRecipeTotals } from '@/lib/recipe-math';
import type { Batch, Plan, Recipe } from '@/lib/recipe-types';
import { Button, IconButton } from '../ui/button';
import { SwipeRow } from '../ui/swipe-row';

const CARD = 'rounded-panel border border-edge bg-surface px-4 pt-3';
const LINK = 'min-h-12 shrink-0 rounded-control px-2.5 text-meta font-semibold';

const toDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
/** "Today", or "Dec 15" */
export function shortDate(key: string, today: string): string {
  return key === today
    ? 'Today'
    : toDate(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
const timesMade = (n = 0) =>
  n === 0 ? 'Not made yet' : n === 1 ? 'Made once' : n === 2 ? 'Made twice' : `Made ${n} times`;

/** A serving's four numbers on one line, as in the log's meal totals. */
export function Macros({ recipe }: { recipe: Recipe }) {
  const { perPortion: p, missing } = getRecipeTotals(recipe);
  const parts: Array<[string, string]> = [
    [`${formatNumber(getNetCarbs(p))}g`, 'net carbs'],
    [formatNumber(Math.round(p.calories)), 'cal'],
    [`${Math.round(p.fatGrams)}g`, 'fat'],
    [`${Math.round(p.proteinGrams)}g`, 'protein'],
  ];
  return (
    <>
      <span className="mt-2 grid grid-cols-[minmax(max-content,1.75fr)_minmax(max-content,1fr)_minmax(max-content,1fr)_auto] gap-x-2 text-note text-ink-muted">
        {parts.map(([n, unit]) => (
          <span key={unit} className="whitespace-nowrap">
            <b className="text-total font-bold text-ink">{n}</b> {unit}
          </span>
        ))}
      </span>
      {missing.length > 0 && (
        <span className="mt-1 block text-note text-ink-muted">
          Not counted: {missing.join(', ')}
        </span>
      )}
    </>
  );
}

export interface PlanActions {
  onChange: (plan: Plan) => void;
  onAte: (plan: Plan) => void;
  onDidntEat: (plan: Plan) => void;
}

/** The days picked for a food, worded so past and future can't be confused. */
export function PlanRows({ plans, now, onChange, onAte, onDidntEat }: { plans: Plan[]; now: Date } & PlanActions) {
  if (plans.length === 0) return null;
  return (
    <ul className="mt-2 border-t border-line">
      {[...plans]
        .sort((a, b) => a.day.localeCompare(b.day))
        .map((plan) => {
          const { text, when } = describePlan(plan, now);
          return (
            <li key={plan.id} className="flex items-center border-b border-line py-0.5">
              <span className="min-w-0 flex-1 text-meta leading-snug">
                {text}
                <span className="block text-caption text-ink-muted">{formatServings(plan.servings)}</span>
              </span>
              {when === 'past' ? (
                <button type="button" onClick={() => onDidntEat(plan)} className={`${LINK} text-ink-muted`}>
                  Didn’t eat it
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onChange(plan)}
                  className={`${LINK} text-ink-muted ${when === 'later' ? '-mr-2.5' : ''}`}
                >
                  Change
                </button>
              )}
              {when !== 'later' && (
                <button type="button" onClick={() => onAte(plan)} className={`${LINK} -mr-2.5 text-accent`}>
                  Ate it
                </button>
              )}
            </li>
          );
        })}
    </ul>
  );
}

interface LeftoverCardProps extends PlanActions {
  recipe: Recipe;
  batch: Batch;
  plans: Plan[];
  now: Date;
  today: string;
  stillHave: boolean;
  onOpen: () => void;
  onLog: () => void;
  onToss: () => void;
  onKeep: () => void;
}

export function LeftoverCard({ recipe, batch, plans, now, today, stillHave, onOpen, onLog, onToss, onKeep, ...actions }: LeftoverCardProps) {
  return (
    <li className={`${CARD} pb-3`}>
      <button type="button" onClick={onOpen} className="block w-full rounded-control text-left">
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 text-pretty break-words font-semibold leading-tight">{recipe.title}</span>
          <span className="shrink-0 text-note text-ink-muted">{formatServings(batch.servingsLeft)} left</span>
        </span>
        <span className="mt-0.5 block text-note text-ink-muted">
          Made {batch.madeOn === today ? 'today' : shortDate(batch.madeOn, today)}
        </span>
        <Macros recipe={recipe} />
      </button>
      <PlanRows plans={plans} now={now} {...actions} />
      {stillHave && (
        <div className="mt-2 flex items-center border-y border-line py-0.5">
          <span className="min-w-0 flex-1 text-meta font-semibold">Still have this?</span>
          <button type="button" onClick={onToss} className={`${LINK} text-ink-muted`}>Toss</button>
          <button type="button" onClick={onKeep} className={`${LINK} -mr-2.5 text-accent`}>Yes</button>
        </div>
      )}
      <div className="mt-2.5 flex gap-2">
        <Button size="sm" className="flex-[2]" onClick={onLog}>Log or schedule</Button>
        <Button size="sm" variant="on-surface" className="flex-1" onClick={onToss}>Toss</Button>
      </div>
    </li>
  );
}

/** A recipe with a day picked that isn't cooked yet. */
export function ToMakeCard({ recipe, plans, now, onOpen, ...actions }: { recipe: Recipe; plans: Plan[]; now: Date; onOpen: () => void } & PlanActions) {
  return (
    <li className={`${CARD} pb-1`}>
      <button type="button" onClick={onOpen} className="-my-2 flex min-h-12 w-full items-center rounded-control text-left font-semibold leading-tight">
        {recipe.title}
      </button>
      <PlanRows plans={plans} now={now} {...actions} />
    </li>
  );
}

interface RecipeCardProps {
  recipe: Recipe;
  parent?: Recipe;
  today: string;
  onOpen: () => void;
  onStar: () => void;
  onShare: () => void;
  onDelete: () => void;
}

export function RecipeCard({ recipe, parent, today, onOpen, onStar, onShare, onDelete }: RecipeCardProps) {
  return (
    <li className="rounded-panel">
      <SwipeRow onEdit={onOpen} onDelete={onDelete} className={`${CARD} pb-1`}>
        <button type="button" onClick={onOpen} className="block w-full rounded-control text-left">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 text-pretty break-words font-semibold leading-tight">{recipe.title}</span>
            <span className="shrink-0 text-note text-ink-muted">{shortDate(recipe.cookedOn, today)}</span>
          </span>
          <span className="mt-0.5 block text-note text-ink-muted">
            {parent ? `Variation of ${parent.title}` : timesMade(recipe.made)}
          </span>
          <Macros recipe={recipe} />
        </button>
        <div className="-ml-3 mt-0.5 flex">
          <IconButton aria-label={`Favorite: ${recipe.title}`} aria-pressed={Boolean(recipe.starred)} onClick={onStar}>
            <Star className={recipe.starred ? 'fill-current text-accent' : 'text-ink-muted'} />
          </IconButton>
          <IconButton aria-label={`Edit ${recipe.title}`} onClick={onOpen}>
            <Pencil className="text-ink-muted" />
          </IconButton>
          <IconButton aria-label={`Share ${recipe.title}`} onClick={onShare}>
            <Share2 className="text-ink-muted" />
          </IconButton>
          <IconButton aria-label={`Delete ${recipe.title}`} onClick={onDelete}>
            <Trash2 className="text-ink-muted" />
          </IconButton>
        </div>
      </SwipeRow>
    </li>
  );
}

/** A recipe left before it was saved. Kept on this phone only. */
export function UnsavedCard({ title, note, onContinue, onDiscard }: { title: string; note: string; onContinue: () => void; onDiscard: () => void }) {
  return (
    <li className="rounded-panel border-[1.5px] border-dashed border-line px-4 pb-3 pt-3">
      <p className="text-pretty break-words font-semibold leading-tight">{title}</p>
      <p className="mt-0.5 text-note text-ink-muted">{note}</p>
      <div className="mt-2.5 flex gap-2">
        <Button size="sm" className="flex-[2]" onClick={onContinue}>Keep working on it</Button>
        <Button size="sm" variant="secondary" className="flex-1" onClick={onDiscard}>Discard</Button>
      </div>
    </li>
  );
}

export function SectionToggle({ title, count, open, onToggle }: { title: string; count: number; open: boolean; onToggle: () => void }) {
  const Arrow = open ? ChevronUp : ChevronDown;
  return (
    <h2>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-12 w-full items-center justify-between rounded-control px-1 text-left">
        <span className="text-title font-bold">
          {title} <span className="font-medium text-ink-muted">({count})</span>
        </span>
        <Arrow className="text-ink-muted" />
      </button>
    </h2>
  );
}

/** The Log screen's one line about scheduled food. Opens Leftovers. */
export function ScheduledLine({ text, onOpen }: { text: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-control px-2 text-left text-meta font-semibold"
    >
      <span className="min-w-0 truncate">{text}</span>
      <ChevronRight className="h-5 w-5 shrink-0 text-ink-muted" />
    </button>
  );
}
