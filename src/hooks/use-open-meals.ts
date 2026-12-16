import { useCallback, useState } from 'react';
import type { MealType } from '@/lib/types';

const NONE: ReadonlySet<MealType> = new Set();

/** Which meals are open. Every day starts with all of them closed. */
export function useOpenMeals(dayKey: string) {
  const [state, setState] = useState({ dayKey, meals: NONE });
  const openMeals = state.dayKey === dayKey ? state.meals : NONE;

  const toggleMeal = useCallback(
    (type: MealType) =>
      setState((prev) => {
        const meals = new Set(prev.dayKey === dayKey ? prev.meals : NONE);
        if (!meals.delete(type)) meals.add(type);
        return { dayKey, meals };
      }),
    [dayKey]
  );

  return { openMeals, toggleMeal };
}
