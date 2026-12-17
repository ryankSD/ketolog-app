import { describeRecipe } from '@/lib/recipe-text';
import type { Recipe } from '@/lib/recipe-types';

/** The recipe on paper. Never shows on screen. */
export function RecipePrint({ recipe }: { recipe: Recipe }) {
  const { title, facts, sections, steps } = describeRecipe(recipe);
  return (
    <article className="hidden text-control print:block">
      <h1 className="text-figure font-bold">{title}</h1>
      {facts.map((fact) => (
        <p key={fact} className="mt-1 text-note">
          {fact}
        </p>
      ))}
      <h2 className="mt-4 text-title font-bold">Ingredients</h2>
      {sections.map(({ section, lines }) => (
        <div key={section} className="mt-1.5 break-inside-avoid">
          {section && <h3 className="font-bold">{section}</h3>}
          <ul className="list-disc pl-5">
            {lines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      ))}
      {steps.length > 0 && (
        <>
          <h2 className="mt-4 text-title font-bold">Steps</h2>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5">
            {steps.map((step, i) => (
              <li key={i} className="break-inside-avoid">
                {step.title && <b>{step.title}. </b>}
                {step.text}
              </li>
            ))}
          </ol>
        </>
      )}
    </article>
  );
}
