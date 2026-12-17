import { useCallback, useState } from 'react';
import { guessIntent } from '@/lib/intent';
import type { MealComposer } from './use-meal-composer';
import type { RecipeChat } from './use-recipe-chat';

/**
 * The chat box on the Log screen and the Recipes page. It logs food or starts
 * a recipe, and asks "Did you eat this, or want to make it?" when it can't tell.
 */
export function useChatBox(
  composer: Pick<MealComposer, 'input' | 'setInput' | 'attachments' | 'parse'>,
  recipeChat: Pick<RecipeChat, 'startNew' | 'send'>,
  openRecipe: () => void
) {
  const [asking, setAsking] = useState<string | null>(null);
  const { input, setInput, attachments, parse } = composer;
  const { startNew, send } = recipeChat;

  const make = useCallback(
    (text: string) => {
      setInput('');
      startNew();
      openRecipe();
      void send(text);
    },
    [openRecipe, send, setInput, startNew]
  );

  const submit = useCallback(() => {
    const text = input.trim();
    const intent = text ? guessIntent(text, attachments.length > 0) : 'log';
    if (intent === 'log') return void parse();
    if (intent === 'make') return make(text);
    setAsking(text);
  }, [attachments.length, input, make, parse]);

  return {
    submit,
    asking,
    ate: () => {
      setAsking(null);
      void parse();
    },
    makeIt: () => {
      if (asking) make(asking);
      setAsking(null);
    },
    cancel: () => setAsking(null),
  };
}
