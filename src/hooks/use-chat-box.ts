import { useCallback, useState } from 'react';
import { guessIntent } from '@/lib/intent';
import type { MealComposer } from './use-meal-composer';
import type { RecipeChat } from './use-recipe-chat';

/**
 * The chat boxes on the Log screen and the Recipes page. The first logs food
 * or starts a recipe, and asks "Did you eat this, or want to make it?" when it
 * can't tell. The second always starts a recipe.
 */
export function useChatBox(
  composer: Pick<MealComposer, 'input' | 'setInput' | 'attachments' | 'parse'>,
  recipeChat: Pick<RecipeChat, 'startNew' | 'send'>,
  openRecipe: () => void
) {
  const [asking, setAsking] = useState<string | null>(null);
  const [newRecipe, setNewRecipe] = useState('');
  const { input, setInput, attachments, parse } = composer;
  const { startNew, send } = recipeChat;

  const make = useCallback(
    (text: string) => {
      startNew();
      openRecipe();
      return send(text);
    },
    [openRecipe, send, startNew]
  );

  const submit = useCallback(() => {
    const text = input.trim();
    const intent = text ? guessIntent(text, attachments.length > 0) : 'log';
    if (intent === 'log') return void parse();
    if (intent === 'make') {
      setInput('');
      return void make(text);
    }
    setAsking(text);
  }, [attachments.length, input, make, parse, setInput]);

  return {
    submit,
    /** What is typed on the Recipes page */
    newRecipe,
    setNewRecipe,
    createRecipe: () => {
      setNewRecipe('');
      void make(newRecipe).then((isAnswered) => {
        // Put back to try again, unless something new was typed
        if (!isAnswered) setNewRecipe((now) => now || newRecipe);
      });
    },
    asking,
    ate: () => {
      setAsking(null);
      void parse();
    },
    makeIt: () => {
      if (asking) {
        setInput('');
        void make(asking);
      }
      setAsking(null);
    },
    cancel: () => setAsking(null),
  };
}
