export type Intent = 'log' | 'make' | 'ask';

const ATE = /\b(?:i|we)\s+(?:just\s+)?(?:had|ate)\b|^(?:had|ate)\b/i;
const AMOUNT_OF = /^(?:a|an|one|half|\d[\d./]*|[¼½¾⅓⅔])\s+(?:\w+\s+)?of\b/i;
const MAKE = /\?|\b(?:make|cook|bake|recipe|dinner idea)\b|\bi(?:'ve| have)\b/i;

/**
 * Whether the chat box is being asked to log food or to start a recipe. Only
 * clear cases are decided; the rest are asked about.
 */
export function guessIntent(text: string, hasAttachments: boolean): Intent {
  const said = text.trim();
  if (hasAttachments || ATE.test(said) || AMOUNT_OF.test(said)) return 'log';
  if (MAKE.test(said)) return 'make';
  return 'ask';
}
