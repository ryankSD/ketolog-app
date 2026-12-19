'use client';

import { useState } from 'react';
import { ArrowLeft, Cast, Check, Printer, Share2 } from 'lucide-react';
import type { CastControls } from '@/hooks/use-cast';
import { useDockHeight } from '@/hooks/use-dock-height';
import type { RecipeChat as RecipeChatState } from '@/hooks/use-recipe-chat';
import type { DocState, SaveHow } from '@/hooks/use-recipes';
import { formatMinutes } from '@/lib/leftovers';
import type { Recipe } from '@/lib/recipe-types';
import { TopBar } from '../TopBar';
import { Button, IconButton } from '../ui/button';
import { ConfirmSheet } from '../ui/confirm-sheet';
import { CastBar } from './CastBar';
import { IngredientList } from './IngredientList';
import { IngredientSheet } from './IngredientSheet';
import { RecipeChat } from './RecipeChat';
import { RecipePrint } from './RecipePrint';
import { RecipeTotals } from './RecipeTotals';
import { SaveSheet } from './SaveSheet';

interface RecipeScreenProps {
  chat: RecipeChatState;
  /** The saved recipe the open one started from, or null for a new one */
  base: Recipe | null;
  unsaved: boolean;
  /** "Variation of Keto pizza dough", both ways */
  linked: Array<{ label: string; recipe: Recipe }>;
  docState: DocState | null;
  folderName: string;
  /** Set while this recipe is on the kitchen display */
  casting: CastControls | null;
  /** Undefined where casting isn't possible */
  onCast?: (recipe: Recipe) => void;
  onBack: () => void;
  onOpenLinked: (recipe: Recipe) => void;
  onSave: (how: SaveHow, thenLog: boolean) => void;
  onLog: (recipe: Recipe) => void;
  onPrint: (recipe: Recipe) => void;
  onShare: (recipe: Recipe) => void;
  onRetryDoc: (recipeId: string) => void;
  onRememberPreference: (preference: string) => void;
}

type OpenSheet =
  | { kind: 'ingredient'; id: string; labelPhoto?: File }
  | { kind: 'save'; thenLog: boolean }
  | { kind: 'discard' };

function SavedState({ base, docState, onRetry }: { base: Recipe; docState: DocState | null; onRetry: () => void }) {
  if (docState === 'saving') {
    return <span className="text-ink-muted">Saving to Google Drive…</span>;
  }
  const inDrive = base.driveFileId || (base.original && !base.edited);
  if (inDrive && docState === null) {
    return (
      <span className="flex items-center gap-1.5 text-ink-muted">
        <Check className="h-5 w-5" />
        Saved in Google Drive
      </span>
    );
  }
  if (docState === 'no-drive') {
    return <span className="text-ink-muted">Saved on this phone. Connect Google Drive in Settings to save it there too.</span>;
  }
  return (
    <>
      <span className="text-ink-muted">
        {docState === 'failed' ? 'Saved on this phone. The Google Doc wasn’t made.' : 'Saved on this phone'}
      </span>
      <button type="button" onClick={onRetry} className="-my-3 -mr-2 min-h-12 shrink-0 rounded-control px-2 font-semibold text-accent">
        Save to Drive
      </button>
    </>
  );
}

/** A recipe being written or changed, with the conversation below. */
export function RecipeScreen({
  chat,
  base,
  unsaved,
  linked,
  docState,
  folderName,
  casting,
  onCast,
  onBack,
  onOpenLinked,
  onSave,
  onLog,
  onPrint,
  onShare,
  onRetryDoc,
  onRememberPreference,
}: RecipeScreenProps) {
  const { recipe, totals, lookingUp, current } = chat;
  const dockRef = useDockHeight();
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const closeSheet = () => setSheet(null);

  const editing =
    sheet?.kind === 'ingredient'
      ? recipe?.ingredients.find((i) => i.id === sheet.id)
      : undefined;
  const isNew = base === null;

  return (
    <>
      <div className="print:hidden">
        <TopBar
          title={isNew ? 'New recipe' : 'Recipe'}
          back={
            <IconButton aria-label="Back" onClick={onBack}>
              <ArrowLeft />
            </IconButton>
          }
          actions={
            recipe &&
            base &&
            !unsaved && (
              <>
                {onCast && !casting && (
                  <IconButton aria-label="Cast to a display" onClick={() => onCast(base)}>
                    <Cast />
                  </IconButton>
                )}
                <IconButton aria-label="Print" onClick={() => onPrint(base)}>
                  <Printer />
                </IconButton>
                <IconButton aria-label="Share" onClick={() => onShare(base)}>
                  <Share2 />
                </IconButton>
              </>
            )
          }
        />

        <main className="mx-auto max-w-3xl px-5 pb-[calc(var(--dock-h)+32px)]">
          {recipe && totals ? (
            <>
              <RecipeTotals totals={totals} isLookingUp={lookingUp.size > 0} />
              <h2 className="mt-2 text-balance break-words text-figure font-bold leading-tight">{recipe.title}</h2>
              <p className="mt-1 text-meta text-ink-muted">
                Serves {recipe.portionsMade}
                {recipe.totalMinutes ? ` · ${formatMinutes(recipe.totalMinutes)}` : ''}
              </p>
              {linked.map(({ label, recipe: other }) => (
                <button
                  key={other.id}
                  type="button"
                  onClick={() => onOpenLinked(other)}
                  className="-mx-2 block min-h-12 rounded-control px-2 text-left"
                >
                  {label} <span className="font-semibold text-accent underline underline-offset-3">{other.title}</span>
                </button>
              ))}
              <div role="status" className="mt-3 flex min-h-15 items-center gap-3 border-y border-line py-2 text-meta">
                {!unsaved && base ? (
                  <>
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
                      <SavedState base={base} docState={docState} onRetry={() => onRetryDoc(base.id)} />
                    </span>
                    <Button size="sm" className="shrink-0" onClick={() => onLog(base)}>
                      Log or schedule
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 leading-snug">
                      <b className="block font-semibold">{isNew ? 'Not saved yet' : 'Changes not saved'}</b>
                      <span className="block text-note text-ink-muted">
                        {isNew ? 'Kept on this phone' : 'Discard undoes them'}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="shrink-0"
                      onClick={() => (isNew ? setSheet({ kind: 'discard' }) : chat.revert())}
                    >
                      Discard
                    </Button>
                    <Button size="sm" className="shrink-0" onClick={() => setSheet({ kind: 'save', thenLog: false })}>
                      Save
                    </Button>
                  </>
                )}
              </div>
              <div className="h-4" />
              <IngredientList
                ingredients={recipe.ingredients}
                lookingUp={lookingUp}
                onOpen={(id) => setSheet({ kind: 'ingredient', id })}
              />
              {recipe.steps.length > 0 && (
                <section className="mt-7">
                  <h3 className="text-title font-bold">Steps</h3>
                  <ol className="mt-2 grid gap-4">
                    {recipe.steps.map((step, i) => (
                      <li key={i} className="grid grid-cols-[1.75rem_1fr]">
                        <span className="font-bold text-ink-muted">{i + 1}.</span>
                        <p className="max-w-[65ch]">
                          {step.title && <b>{step.title}. </b>}
                          {step.text}
                        </p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          ) : (
            <div className="pt-10">
              <h2 className="text-balance text-figure font-bold leading-tight">
                {current?.original ? `Reading ${current.original.name}…` : 'What do you have?'}
              </h2>
              {!current?.original && (
                <p className="mt-2 max-w-[60ch] text-ink-muted">
                  Say what’s on hand and roughly how much, such as “4 chicken thighs, half a cabbage and some cream”.
                  You can change the recipe by talking it through.
                </p>
              )}
            </div>
          )}
        </main>

        <div
          ref={dockRef}
          className="fixed inset-x-0 bottom-0 z-5 border-t border-edge bg-canvas pb-[calc(10px+var(--safe-b))] pt-2.5 shadow-dock"
        >
          {casting && <CastBar controls={casting} />}
          <RecipeChat
            chat={chat}
            onLabelPhoto={(id, labelPhoto) => setSheet({ kind: 'ingredient', id, labelPhoto })}
            onRememberPreference={onRememberPreference}
          />
        </div>

        {editing && (
          <IngredientSheet
            key={editing.id}
            ingredient={editing}
            labelPhoto={sheet?.kind === 'ingredient' ? sheet.labelPhoto : undefined}
            onSave={(values) => {
              chat.editIngredient(editing.id, values);
              closeSheet();
            }}
            onRemove={() => {
              chat.removeIngredient(editing.id);
              closeSheet();
            }}
            onClose={closeSheet}
          />
        )}
        {sheet?.kind === 'save' && recipe && (
          <SaveSheet
            recipe={recipe}
            base={base}
            original={current?.original}
            folderName={folderName}
            thenLog={sheet.thenLog}
            onSave={(how) => {
              closeSheet();
              onSave(how, sheet.thenLog);
            }}
            onClose={closeSheet}
          />
        )}
        {sheet?.kind === 'discard' && current && (
          <ConfirmSheet
            title="Discard this recipe?"
            description="It hasn’t been saved, so it can’t be brought back."
            confirmLabel="Discard"
            onConfirm={() => {
              closeSheet();
              chat.discard(current.id);
              onBack();
            }}
            onClose={closeSheet}
          />
        )}
      </div>
      {recipe && <RecipePrint recipe={recipe} />}
    </>
  );
}
