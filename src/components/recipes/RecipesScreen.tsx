'use client';

import { useState, type ReactNode, type Ref } from 'react';
import { ArrowDown, ArrowLeft, ChartNoAxesColumn, RefreshCcw, Settings2 } from 'lucide-react';
import type { RecipeList } from '@/hooks/use-recipe-list';
import { formatServings, needsStillHave, toDayKey } from '@/lib/leftovers';
import type { Batch, Recipe, RecipeBook } from '@/lib/recipe-types';
import type { DriveFileItem } from '@/lib/types';
import { TopBar } from '../TopBar';
import { IconButton } from '../ui/button';
import { ConfirmSheet } from '../ui/confirm-sheet';
import { SearchField } from '../ui/field';
import { DriveRecipes } from './DriveRecipes';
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
  /** Anything that went wrong, above the recipes */
  notices: ReactNode;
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
  /** A file in the Drive folder that KetoLog hasn't read yet */
  onOpenFile: (file: DriveFileItem) => void;
  onConnectDrive: () => void;
}

type Confirm = { kind: 'toss'; batch: Batch; recipe: Recipe } | { kind: 'delete'; recipe: Recipe };

/** Leftovers, what is scheduled, every saved recipe, then the rest of the Drive folder. */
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
        {props.notices}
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
          {book.recipes.length > 0 && (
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
          )}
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
                  : list.drive.files.length > 0
                    ? 'None in KetoLog yet. Open one from your folder, or create one below.'
                    : 'None in KetoLog yet. Create one below.'}
            </p>
          )}
        </section>
        {!list.onlyFavorites && (
          <DriveRecipes
            drive={list.drive}
            onOpen={props.onOpenFile}
            onOpenSettings={props.onOpenSettings}
            onConnect={props.onConnectDrive}
          />
        )}
      </main>
      <div ref={props.dockRef} className="fixed inset-x-0 bottom-0 z-5 bg-canvas pb-[calc(10px+var(--safe-b))] pt-2.5 shadow-dock">
        <div className="mx-auto max-w-3xl px-3">{props.dock}</div>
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
