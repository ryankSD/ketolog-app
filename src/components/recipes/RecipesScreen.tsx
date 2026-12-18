'use client';

import { useState, type ReactNode, type Ref } from 'react';
import { ArrowDown, ArrowLeft, ChartNoAxesColumn, FileText, Image as ImageIcon, Loader2, RefreshCcw, Settings2 } from 'lucide-react';
import type { RecipeList } from '@/hooks/use-recipe-list';
import { formatServings, needsStillHave, toDayKey } from '@/lib/leftovers';
import type { Batch, Recipe, RecipeBook } from '@/lib/recipe-types';
import type { DriveFileItem } from '@/lib/types';
import { TopBar } from '../TopBar';
import { IconButton } from '../ui/button';
import { ConfirmSheet } from '../ui/confirm-sheet';
import { SearchField } from '../ui/field';
import { LeftoverCard, RecipeCard, SectionToggle, ToMakeCard, UnsavedCard, type PlanActions } from './RecipeCards';

const SORT_BUTTON =
  'inline-flex min-h-12 items-center gap-1.5 whitespace-nowrap rounded-control px-3 text-meta font-semibold transition duration-150 active:scale-[0.97]';
const tone = (on: boolean) => (on ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-surface');

export interface UnsavedItem {
  id: string;
  title: string;
  note: string;
}

interface RecipesScreenProps {
  book: RecipeBook;
  list: RecipeList;
  unsaved: UnsavedItem[];
  /** Demo mode: the recipes are invented */
  isSample: boolean;
  syncing: boolean;
  dock: ReactNode;
  dockRef: Ref<HTMLDivElement>;
  planActions: PlanActions;
  onBack: () => void;
  onSync: () => void;
  onOpenInsights: () => void;
  onOpenSettings: () => void;
  onOpenRecipe: (recipe: Recipe) => void;
  onResume: (draftId: string) => void;
  onDiscard: (draftId: string) => void;
  onLogBatch: (batch: Batch) => void;
  onToss: (batch: Batch) => void;
  onKeep: (batch: Batch) => void;
  onStar: (recipe: Recipe) => void;
  onShare: (recipe: Recipe) => void;
  onDelete: (recipe: Recipe) => void;
  onBringIn: (file: DriveFileItem) => void;
}

type Confirm = { kind: 'toss'; batch: Batch; recipe: Recipe } | { kind: 'delete'; recipe: Recipe };

/** Leftovers first, then what is scheduled, then every saved recipe. */
export function RecipesScreen(props: RecipesScreenProps) {
  const { book, list, unsaved, planActions } = props;
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const now = new Date();
  const today = toDayKey(now);
  const find = (id: string) => book.recipes.find((r) => r.id === id);

  const leftovers = [...book.batches]
    .filter((b) => find(b.recipeId))
    .sort((a, b) => a.madeOn.localeCompare(b.madeOn));
  const toMake = book.recipes.filter((r) => book.plans.some((p) => p.recipeId === r.id && !p.batchId));
  const { searching } = list;

  return (
    <>
      <TopBar
        title="Recipes"
        back={
          <IconButton aria-label="Back to the log" onClick={props.onBack}>
            <ArrowLeft />
          </IconButton>
        }
        actions={
          <>
            <IconButton aria-label="Sync recipes" aria-busy={props.syncing} onClick={props.onSync}>
              <RefreshCcw className={props.syncing ? 'animate-spin' : ''} />
            </IconButton>
            <IconButton aria-label="Insights" onClick={props.onOpenInsights}>
              <ChartNoAxesColumn />
            </IconButton>
            <IconButton aria-label="Settings" onClick={props.onOpenSettings}>
              <Settings2 />
            </IconButton>
          </>
        }
      />
      <main className="mx-auto max-w-3xl px-3 pb-[calc(var(--dock-h)+32px)] pt-1.5">
        {props.isSample && (
          <p className="mb-2 px-1 text-note text-ink-muted">Sample recipes, made up for trying the app.</p>
        )}

        {!searching && unsaved.length > 0 && (
          <section className="mb-4 mt-1">
            <h2 className="flex min-h-12 items-center px-1 text-title font-bold">Not saved yet</h2>
            <ul className="grid gap-2.5">
              {unsaved.map((d) => (
                <UnsavedCard
                  key={d.id}
                  title={d.title}
                  note={d.note}
                  onContinue={() => props.onResume(d.id)}
                  onDiscard={() => props.onDiscard(d.id)}
                />
              ))}
            </ul>
          </section>
        )}

        {!searching && leftovers.length > 0 && (
          <section className="mb-4">
            <SectionToggle
              title="Leftovers"
              count={leftovers.length}
              open={list.leftoversOpen}
              onToggle={() => list.setLeftoversOpen(!list.leftoversOpen)}
            />
            {list.leftoversOpen && (
              <ul className="mt-1 grid gap-2.5">
                {leftovers.map((batch) => {
                  const recipe = find(batch.recipeId)!;
                  return (
                    <LeftoverCard
                      key={batch.id}
                      recipe={recipe}
                      batch={batch}
                      plans={book.plans.filter((p) => p.batchId === batch.id)}
                      now={now}
                      today={today}
                      stillHave={needsStillHave(batch, now)}
                      onOpen={() => props.onOpenRecipe(recipe)}
                      onLogBatch={() => props.onLogBatch(batch)}
                      onToss={() => setConfirm({ kind: 'toss', batch, recipe })}
                      onKeep={() => props.onKeep(batch)}
                      {...planActions}
                    />
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {!searching && toMake.length > 0 && (
          <section className="mb-4">
            <SectionToggle
              title="Scheduled to make"
              count={toMake.length}
              open={list.toMakeOpen}
              onToggle={() => list.setToMakeOpen(!list.toMakeOpen)}
            />
            {list.toMakeOpen && (
            <ul className="grid gap-2.5">
              {toMake.map((recipe) => (
                <ToMakeCard
                  key={recipe.id}
                  recipe={recipe}
                  plans={book.plans.filter((p) => p.recipeId === recipe.id && !p.batchId)}
                  now={now}
                  onOpen={() => props.onOpenRecipe(recipe)}
                  {...planActions}
                />
              ))}
            </ul>
            )}
          </section>
        )}

        <section>
          <h2 className="px-1 text-title font-bold">My recipes</h2>
          <div className="mt-2 flex">
            <SearchField value={list.query} onChange={list.setQuery} placeholder="Find a recipe" aria-label="Find a recipe" />
          </div>
          <div role="group" aria-label="Sort and filter recipes" className="mb-2.5 mt-1.5 flex gap-1">
            <button type="button" aria-pressed={list.sort === 'recent'} onClick={() => list.setSort('recent')} className={`${SORT_BUTTON} ${tone(list.sort === 'recent')}`}>
              Recent{list.sort === 'recent' && <ArrowDown className="h-5 w-5" />}
            </button>
            <button type="button" aria-pressed={list.sort === 'made'} onClick={() => list.setSort('made')} className={`${SORT_BUTTON} ${tone(list.sort === 'made')}`}>
              Most made{list.sort === 'made' && <ArrowDown className="h-5 w-5" />}
            </button>
            <button type="button" aria-pressed={list.onlyFavorites} onClick={list.toggleFavorites} className={`${SORT_BUTTON} ml-auto ${tone(list.onlyFavorites)}`}>
              Favorites
            </button>
          </div>
          <ul className="grid gap-2.5">
            {list.shown.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                parent={recipe.variationOf ? find(recipe.variationOf) : undefined}
                today={today}
                onOpen={() => props.onOpenRecipe(recipe)}
                onStar={() => props.onStar(recipe)}
                onShare={() => props.onShare(recipe)}
                onDelete={() => setConfirm({ kind: 'delete', recipe })}
              />
            ))}
          </ul>
          {list.shown.length === 0 && (
            <p className="px-2 py-3.5 text-ink-muted">
              {searching
                ? 'No saved recipe matches that.'
                : list.onlyFavorites
                  ? 'No favorite recipes yet. Tap the star on one to add it.'
                  : 'No recipes yet. Say what you have below, and a recipe starts.'}
            </p>
          )}
          {(list.driveFiles.length > 0 || list.driveLoading) && (
            <>
              <h3 className="mt-5 px-1 text-meta font-semibold">In your Drive, not in KetoLog yet</h3>
              {list.driveLoading && list.driveFiles.length === 0 && (
                <p className="flex min-h-12 items-center gap-2 px-1 text-meta text-ink-muted">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Looking in your Drive…
                </p>
              )}
              <ul className="mt-1">
                {list.driveFiles.map((file) => {
                  const Icon = file.mimeType.startsWith('image/') ? ImageIcon : FileText;
                  return (
                    <li key={file.id} className="border-b border-line">
                      <button type="button" onClick={() => props.onBringIn(file)} className="flex min-h-14 w-full items-center gap-3 px-1 text-left">
                        <Icon className="h-5 w-5 shrink-0 text-accent" />
                        <span className="min-w-0 flex-1 break-words">{file.name}</span>
                        <span className="text-meta font-semibold text-accent">Bring in</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </main>
      <div ref={props.dockRef} className="fixed inset-x-0 bottom-0 z-5 bg-canvas pb-[calc(10px+var(--safe-b))] pt-2.5 shadow-dock">
        {props.dock}
      </div>

      {confirm?.kind === 'toss' && (
        <ConfirmSheet
          title={`Toss the ${confirm.recipe.title.toLowerCase()}?`}
          description={`The ${formatServings(confirm.batch.servingsLeft)} left will be removed. Nothing is logged, and the recipe stays.`}
          confirmLabel="Toss"
          onClose={() => setConfirm(null)}
          onConfirm={() => {
            props.onToss(confirm.batch);
            setConfirm(null);
          }}
        />
      )}
      {confirm?.kind === 'delete' && (
        <ConfirmSheet
          title="Delete this recipe?"
          description={`${confirm.recipe.title} will be deleted from KetoLog, with any leftovers. Food you already logged stays, and so does its Google Doc.`}
          confirmLabel="Delete"
          onClose={() => setConfirm(null)}
          onConfirm={() => {
            props.onDelete(confirm.recipe);
            setConfirm(null);
          }}
        />
      )}
    </>
  );
}
