'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ExternalLink, Loader2 } from 'lucide-react';
import { useFoodLookup } from '@/hooks/use-food-lookup';
import {
  gramsToOunces,
  ouncesToGrams,
  readOunces,
  replaceOunces,
} from '@/lib/ingredient-line';
import { labelToFood, UNNAMED_LABEL, type LabelValues } from '@/lib/label';
import type { FoodMatch, Ingredient, Nutrition } from '@/lib/recipe-types';
import { Button } from '../ui/button';
import { NumberField, SearchField, TextField } from '../ui/field';
import { Notice } from '../ui/notice';
import { Sheet, SheetBody, SheetFooter } from '../ui/sheet';

interface IngredientSheetProps {
  ingredient: Ingredient;
  /** A photo already taken. Opens on its numbers, to check and save */
  labelPhoto?: File;
  onSave: (values: Pick<Ingredient, 'line' | 'grams' | 'food'>) => void;
  onRemove: () => void;
  onClose: () => void;
}

type Step = 'edit' | 'search' | 'label';

const LABEL_FIELDS: Array<{ key: keyof Nutrition; label: string }> = [
  { key: 'calories', label: 'Calories' },
  { key: 'fatGrams', label: 'Fat' },
  { key: 'totalCarbsGrams', label: 'Total carbs' },
  { key: 'fiberGrams', label: 'Fiber' },
  { key: 'sugarAlcoholsGrams', label: 'Sugar alc' },
  { key: 'proteinGrams', label: 'Protein' },
];

const makeEmptyLabel = (productName: string): LabelValues => ({
  productName,
  brand: '',
  servingGrams: 0,
  perServing: {
    calories: 0,
    fatGrams: 0,
    proteinGrams: 0,
    totalCarbsGrams: 0,
    fiberGrams: 0,
    sugarAlcoholsGrams: 0,
  },
});

/** Where a food's numbers come from, with the page when there is one. */
function FoodSource({ food }: { food: FoodMatch }) {
  return (
    <>
      <p className="break-words font-semibold">{food.name}</p>
      {food.sourceUrl ? (
        <a
          href={food.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-12 items-center gap-1.5 text-meta font-semibold text-accent underline underline-offset-3"
        >
          See the label
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      ) : (
        <p className="text-meta text-ink-muted">
          {food.source === 'usda' ? 'From USDA' : 'From a label'}
        </p>
      )}
    </>
  );
}

/** Changes one ingredient: its line, its weight, or where its numbers are from. */
export function IngredientSheet({
  ingredient,
  labelPhoto,
  onSave,
  onRemove,
  onClose,
}: IngredientSheetProps) {
  const [step, setStep] = useState<Step>(labelPhoto ? 'label' : 'edit');
  const [line, setLine] = useState(ingredient.line);
  const [grams, setGrams] = useState(ingredient.grams);
  const [food, setFood] = useState(ingredient.food);
  const [query, setQuery] = useState(ingredient.name);
  const [label, setLabel] = useState(() => makeEmptyLabel(ingredient.name));
  const lookup = useFoodLookup();
  const photoRef = useRef<HTMLInputElement>(null);

  const { readPhoto } = lookup;
  const fillFromPhoto = useCallback(
    async (photo: File) => {
      const read = await readPhoto(photo);
      if (!read) return;
      // A close-up of the numbers doesn't show what the product is
      const productName =
        read.productName === UNNAMED_LABEL ? ingredient.name : read.productName;
      setLabel({ ...read, productName });
    },
    [ingredient.name, readPhoto]
  );
  useEffect(() => {
    if (labelPhoto) void fillFromPhoto(labelPhoto);
  }, [fillFromPhoto, labelPhoto]);

  // A line such as "9 oz steak" and the weight say the same thing
  const changeLine = (next: string) => {
    setLine(next);
    const ounces = readOunces(next);
    if (ounces && ounces !== readOunces(line)) setGrams(ouncesToGrams(ounces));
  };
  const changeOunces = (ounces: number) => {
    setGrams(ounces > 0 ? ouncesToGrams(ounces) : null);
    if (ounces > 0) setLine((now) => replaceOunces(now, ounces));
  };

  const choose = (next: FoodMatch) => {
    setFood(next);
    setStep('edit');
  };

  const openSearch = () => {
    setStep('search');
    if (!lookup.results) void lookup.search(query);
  };

  const error = lookup.error && (
    <Notice className="mt-3">{lookup.error}</Notice>
  );

  if (step === 'search') {
    return (
      <Sheet
        title="Find nutrition"
        description={ingredient.name}
        onBack={() => setStep('edit')}
        onClose={onClose}
      >
        <SheetBody>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookup.search(query);
            }}
          >
            <SearchField
              aria-label="Food to look up"
              value={query}
              onChange={setQuery}
            />
          </form>
          {error}
          {lookup.busy && (
            <p
              role="status"
              className="flex min-h-13 items-center gap-2 text-ink-muted"
            >
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              Looking…
            </p>
          )}
          {lookup.results?.length === 0 && !lookup.busy && (
            <p className="py-3.5 text-ink-muted">
              Nothing found. Try adding the brand, or use the label.
            </p>
          )}
          <ul className="mt-1.5">
            {lookup.results?.map((result) => (
              <li key={result.sourceId} className="border-b border-line">
                <button
                  type="button"
                  onClick={() => choose(result)}
                  className="flex min-h-13 w-full items-center break-words py-2 text-left active:bg-surface"
                >
                  {result.name}
                </button>
              </li>
            ))}
          </ul>
        </SheetBody>
        <SheetFooter>
          <Button
            variant="secondary"
            size="sm"
            disabled={lookup.busy}
            onClick={() => void lookup.searchLabel(query)}
          >
            Search the web
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setStep('label')}>
            Use the label
          </Button>
        </SheetFooter>
      </Sheet>
    );
  }

  if (step === 'label') {
    return (
      <Sheet
        title="Use the label"
        description="For one serving, as printed"
        onBack={labelPhoto ? undefined : () => setStep('search')}
        onClose={onClose}
      >
        <SheetBody>
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void fillFromPhoto(file);
            }}
          />
          <Button
            variant="secondary"
            className="w-full"
            disabled={lookup.busy}
            onClick={() => photoRef.current?.click()}
          >
            {lookup.busy ? <Loader2 className="animate-spin" /> : <Camera />}
            {lookup.busy ? 'Reading the label…' : 'Take or choose a photo'}
          </Button>
          {error}
          <div className="mt-3 grid gap-2">
            <TextField
              label="Product"
              value={label.productName}
              onChange={(e) =>
                setLabel({ ...label, productName: e.target.value })
              }
            />
            <NumberField
              label="Serving weight on the label"
              unit="g"
              value={label.servingGrams}
              onChange={(servingGrams) => setLabel({ ...label, servingGrams })}
            />
            <div className="grid grid-cols-3 gap-2">
              {LABEL_FIELDS.map(({ key, label: name }) => (
                <NumberField
                  key={key}
                  label={name}
                  unit={key === 'calories' ? undefined : 'g'}
                  value={label.perServing[key]}
                  onChange={(value) =>
                    setLabel({
                      ...label,
                      perServing: { ...label.perServing, [key]: value },
                    })
                  }
                />
              ))}
            </div>
          </div>
        </SheetBody>
        <SheetFooter>
          <Button
            disabled={label.servingGrams <= 0 || !label.productName.trim()}
            onClick={() => {
              const next = labelToFood(label);
              // Asked for by the chat, so there is nothing else to edit
              if (labelPhoto) onSave({ line, grams, food: next });
              else choose(next);
            }}
          >
            Use these numbers
          </Button>
        </SheetFooter>
      </Sheet>
    );
  }

  return (
    <Sheet title={ingredient.name} onClose={onClose}>
      <SheetBody>
        <div className="grid gap-2">
          <TextField
            label="In the recipe"
            value={line}
            onChange={(e) => changeLine(e.target.value)}
          />
          <NumberField
            label="Weight"
            unit="oz"
            value={grams === null ? 0 : gramsToOunces(grams)}
            onChange={changeOunces}
          />
        </div>
        <section className="mt-4">
          <h3 className="text-meta font-semibold text-ink-muted">
            Nutrition from
          </h3>
          <div className="mt-1 flex items-center justify-between gap-3">
            <div className="min-w-0">
              {food ? (
                <FoodSource food={food} />
              ) : (
                <p className="text-ink-muted">Nothing found yet</p>
              )}
            </div>
            <Button variant="secondary" size="sm" onClick={openSearch}>
              {food ? 'Change' : 'Find it'}
            </Button>
          </div>
        </section>
      </SheetBody>
      <SheetFooter>
        <Button variant="danger-soft" className="mr-auto" onClick={onRemove}>
          Remove
        </Button>
        <Button
          disabled={!line.trim()}
          onClick={() => onSave({ line: line.trim(), grams, food })}
        >
          Save
        </Button>
      </SheetFooter>
    </Sheet>
  );
}
