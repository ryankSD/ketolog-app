export type Intent = 'log' | 'make' | 'ask';

const ATE = /\b(?:i|we)\s+(?:just\s+)?(?:had|ate)\b|^(?:had|ate)\b/i;
/** "a serving of", "¼ of", "half a bowl of" */
const AMOUNT_OF = /^(?:a|an|one|half|\d[\d./]*|[¼½¾⅓⅔])\s+(?:\w+\s+){0,2}of\b/i;
/** Asking, or wanting to cook: an amount alone doesn't make it food eaten */
const WANTS = /\?|\b(?:make|cook|bake)\b/i;
const MAKE = /\?|\b(?:make|cook|bake|recipe|dinner idea)\b|\bi(?:'ve| have)\b/i;

/**
 * Whether the chat box is being asked to log food or to start a recipe. Only
 * clear cases are decided; the rest are asked about.
 */
export function guessIntent(text: string, hasAttachments: boolean): Intent {
  const said = text.trim();
  if (hasAttachments || ATE.test(said)) return 'log';
  if (AMOUNT_OF.test(said) && !WANTS.test(said)) return 'log';
  if (MAKE.test(said)) return 'make';
  return 'ask';
}
