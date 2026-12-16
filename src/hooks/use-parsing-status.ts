import { useEffect, useState } from 'react';
import type { MediaAttachment } from '@/lib/types';

const SECONDS_PER_STAGE = 3;

function getStages(attachments: MediaAttachment[]): string[] {
  const hasPhoto = attachments.some((a) => a.kind === 'image');
  const hasRecipe = attachments.some((a) => a.kind !== 'image');
  const calculating = 'Calculating keto macros & net carbs…';
  if (hasPhoto && hasRecipe) {
    return [
      'Reading photo & Google Drive recipe…',
      'Extracting ingredients & nutrition facts…',
      calculating,
    ];
  }
  if (hasPhoto) {
    return [
      'Inspecting photo with Gemini…',
      'Reading nutrition label & portions…',
      calculating,
    ];
  }
  if (hasRecipe) {
    return [
      'Loading recipe from Google Drive…',
      'Analyzing ingredients & serving yield…',
      calculating,
    ];
  }
  return [
    'Analyzing meal & checking nutrition facts…',
    calculating,
    'Preparing your meal to review…',
  ];
}

/** What to say while a meal is being parsed, and for how long it has run. */
export function useParsingStatus(attachments: MediaAttachment[]) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const interval = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const stages = getStages(attachments);
  const stage = Math.min(
    stages.length - 1,
    Math.floor(seconds / SECONDS_PER_STAGE)
  );
  return { text: stages[stage], seconds };
}
