'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useCastDisplay } from '@/hooks/use-cast-display';
import { describePlace } from '@/lib/cast-recipe';

/** Keeps "4 oz" on one line */
const keepWeight = (text: string) => text.replace(/ oz\)$/, '\u00a0oz)');

/** The part under the header. Fades at the bottom while there is more. */
function Scrolling({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);

  const measure = () => {
    const el = ref.current;
    if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  };
  // After every change, since ingredients can arrive while a step is open
  useEffect(measure);

  return (
    <>
      <main ref={ref} className="display-main" onScroll={measure}>
        {children}
      </main>
      {more && <div className="display-more" />}
    </>
  );
}

/** A recipe on the kitchen display: what to get ready, then step by step. */
export function CastDisplay() {
  const { recipe, page, checked, next, back, toggle, stopCooking } = useCastDisplay();

  if (!recipe) {
    return (
      <main className="display-waiting">
        <h1>KetoLog</h1>
        <p className="display-note">Waiting for your phone…</p>
      </main>
    );
  }

  const step = page > 0 ? recipe.steps[page - 1] : null;
  const place = describePlace(page, recipe.steps.length);
  const isLast = page === recipe.steps.length;

  return (
    <div className="display">
      <header className="display-header">
        <div className="display-heading">
          {step?.title && <p className="display-note">{place}</p>}
          <h1>{step ? step.title || place : recipe.title}</h1>
          {!step && <p className="display-note">{recipe.facts}</p>}
        </div>
        <div className="display-buttons">
          {step && (
            <button type="button" className="display-button is-back" onClick={back}>
              Back
            </button>
          )}
          {isLast ? (
            <button type="button" className="display-button" onClick={stopCooking}>
              Stop Cooking
            </button>
          ) : (
            <button type="button" className="display-button" onClick={next}>
              {step ? 'Next' : 'Start Cooking'}
            </button>
          )}
        </div>
      </header>

      <Scrolling key={page}>
        {step ? (
          <>
            {step.uses.length > 0 && (
              <ul className="display-uses">
                {step.uses.map((use, i) => (
                  <li key={i}>{use}</li>
                ))}
              </ul>
            )}
            <p className="display-text">{step.text}</p>
          </>
        ) : (
          recipe.sections.map(({ section, items }) => (
            <section key={section}>
              {section && <h2 className="display-section">{section}</h2>}
              <ul className="display-list">
                {items.map(({ id, text }) => (
                  <li key={id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked.includes(id)}
                      className="display-check"
                      onClick={() => toggle(id)}
                    >
                      <span className="display-box" />
                      <span>{keepWeight(text)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </Scrolling>
    </div>
  );
}
