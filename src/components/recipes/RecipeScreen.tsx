'use client';

import { useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { useDockHeight } from '@/hooks/use-dock-height';
import type { RecipeChat as RecipeChatState } from '@/hooks/use-recipe-chat';
import type { FinishedRecipe } from '@/hooks/use-recipe-finish';
import type { Recipe } from '@/lib/recipe-types';
import { TopBar } from '../TopBar';
import { Button, IconButton } from '../ui/button';
import { ConfirmSheet } from '../ui/confirm-sheet';
import { FinishSheet } from './FinishSheet';
import { IngredientList } from './IngredientList';
import { IngredientSheet } from './IngredientSheet';
import { RecipeChat } from './RecipeChat';
import { RecipePrint } from './RecipePrint';
import { RecipeTotals } from './RecipeTotals';

interface RecipeScreenProps {
  chat: RecipeChatState;
  onBack: () => void;
  onFinish: (recipe: Recipe, finished: FinishedRecipe) => void;
}

type OpenSheet =
  | { kind: 'ingredient'; id: string; labelPhoto?: File }
  | { kind: 'finish' | 'discard' };

/** A recipe being written, with the conversation that writes it below. */
export function RecipeScreen({ chat, onBack, onFinish }: RecipeScreenProps) {
  const { recipe, totals, lookingUp } = chat;
  const dockRef = useDockHeight();
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const closeSheet = () => setSheet(null);

  const editing =
    sheet?.kind === 'ingredient'
      ? recipe?.ingredients.find((i) => i.id === sheet.id)
      : undefined;

  return (
    <>
      <div className="print:hidden">
        <TopBar
          title="New recipe"
          back={
            <IconButton aria-label="Back to the log" onClick={onBack}>
              <ArrowLeft />
            </IconButton>
          }
          actions={
            (recipe || chat.messages.length > 0) && (
              <>
                <IconButton
                  aria-label="Discard this recipe"
                  onClick={() => setSheet({ kind: 'discard' })}
                >
                  <Trash2 />
                </IconButton>
                {recipe && (
                  <Button
                    size="sm"
                    className="mr-1.5"
                    onClick={() => setSheet({ kind: 'finish' })}
                  >
                    Done
                  </Button>
                )}
              </>
            )
          }
        />

        <main className="mx-auto max-w-3xl px-5 pb-[calc(var(--dock-h)+32px)] pt-4">
          {recipe && totals ? (
            <>
              <h2 className="text-balance break-words text-figure font-bold leading-tight">
                {recipe.title}
              </h2>
              <p className="mt-1 text-ink-muted">
                Serving size: {recipe.portionsMade}
              </p>
              <RecipeTotals totals={totals} isLookingUp={lookingUp.size > 0} />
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
                        <span className="font-bold text-ink-muted">
                          {i + 1}.
                        </span>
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
            <div className="pt-6">
              <h2 className="text-balance text-figure font-bold leading-tight">
                What do you have?
              </h2>
              <p className="mt-2 max-w-[60ch] text-ink-muted">
                Say what’s on hand and roughly how much, such as “4 chicken
                thighs, half a cabbage and some cream”. You can change the
                recipe by talking it through.
              </p>
            </div>
          )}
        </main>

        <div
          ref={dockRef}
          className="fixed inset-x-0 bottom-0 z-5 border-t border-edge bg-canvas pb-[calc(10px+var(--safe-b))] pt-2.5 shadow-dock"
        >
          <RecipeChat
            chat={chat}
            onLabelPhoto={(id, labelPhoto) =>
              setSheet({ kind: 'ingredient', id, labelPhoto })
            }
          />
        </div>

        {editing && (
          <IngredientSheet
            key={editing.id}
            ingredient={editing}
            labelPhoto={
              sheet?.kind === 'ingredient' ? sheet.labelPhoto : undefined
            }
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
        {sheet?.kind === 'finish' && recipe && (
          <FinishSheet
            recipe={recipe}
            onSave={(finished) => {
              onFinish(recipe, finished);
              closeSheet();
            }}
            onClose={closeSheet}
          />
        )}
        {sheet?.kind === 'discard' && (
          <ConfirmSheet
            title="Discard this recipe?"
            description="The recipe and its conversation will be deleted."
            confirmLabel="Discard"
            onConfirm={() => {
              chat.clear();
              closeSheet();
            }}
            onClose={closeSheet}
          />
        )}
      </div>
      {recipe && <RecipePrint recipe={recipe} />}
    </>
  );
}
