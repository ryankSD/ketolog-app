import { Loader2 } from 'lucide-react';
import { formatIngredient, groupBySection } from '@/lib/ingredient-line';
import type { Ingredient } from '@/lib/recipe-types';

/** What an ingredient still needs before it can be counted. */
function getNeed({ grams, food }: Ingredient): string | null {
  if (food === null) return 'Add label';
  return grams === null ? 'Add weight' : null;
}

/** Ingredients as a recipe lists them. Tapping one opens it to change. */
export function IngredientList({
  ingredients,
  lookingUp,
  onOpen,
}: {
  ingredients: Ingredient[];
  lookingUp: ReadonlySet<string>;
  onOpen: (id: string) => void;
}) {
  return (
    <section className="mt-3">
      <h3 className="text-title font-bold">Ingredients</h3>
      {groupBySection(ingredients).map(({ section, items }) => (
        <div key={section}>
          {section && (
            <h4 className="mt-3 text-meta font-semibold text-ink-muted">
              {section}
            </h4>
          )}
          <ul className="mt-1">
            {items.map((ingredient) => {
              const need = getNeed(ingredient);
              return (
                <li key={ingredient.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(ingredient.id)}
                    className="-mx-2 flex min-h-12 w-[calc(100%+16px)] items-center gap-3 rounded-control px-2 py-1.5 text-left transition-colors duration-100 hover:bg-surface active:bg-surface"
                  >
                    <span className="min-w-0 flex-1 break-words">
                      {formatIngredient(ingredient.line, ingredient.grams)}
                    </span>
                    {lookingUp.has(ingredient.name) ? (
                      <Loader2
                        aria-label="Looking up nutrition"
                        className="h-5 w-5 animate-spin text-ink-muted"
                      />
                    ) : (
                      need && (
                        <span className="shrink-0 text-meta font-semibold text-accent">
                          {need}
                        </span>
                      )
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
