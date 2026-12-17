'use client';

import { useState } from 'react';
import { ExternalLink, FileText, Image as ImageIcon } from 'lucide-react';
import type { SaveHow } from '@/hooks/use-recipes';
import type { PrintFile } from '@/lib/recipe-share';
import type { OriginalFile, Recipe } from '@/lib/recipe-types';
import { Button } from '../ui/button';
import { StepperField, TextField } from '../ui/field';
import { Segmented } from '../ui/segmented';
import { Sheet, SheetBody, SheetFooter } from '../ui/sheet';

const CHOICES = [
  { value: 'update', label: 'Update recipe' },
  { value: 'variation', label: 'New variation' },
] as const;

interface SaveSheetProps {
  recipe: Recipe;
  /** The saved recipe these are changes to, or null for a new one */
  base: Recipe | null;
  /** The Drive file a new recipe was brought in from */
  original?: OriginalFile;
  folderName: string;
  thenLog: boolean;
  onSave: (how: SaveHow) => void;
  onClose: () => void;
}

/** Names a new recipe, or saves changes as an update or a new variation. */
export function SaveSheet({ recipe, base, original, folderName, thenLog, onSave, onClose }: SaveSheetProps) {
  const [as, setAs] = useState<'update' | 'variation'>('update');
  const [title, setTitle] = useState(base ? `${base.title} 2` : recipe.title);
  const [servings, setServings] = useState(recipe.portionsMade);
  const kept = original ?? base?.original;

  const note = !base
    ? kept
      ? `Saves it in KetoLog. ${kept.name} stays in your Drive as it is.`
      : `Saves it here and as a Google Doc in your ${folderName} folder.`
    : as === 'variation'
      ? `Keeps ${base.title} as it was. This one gets its own Google Doc, and the two stay linked.`
      : kept && !base.driveFileId
        ? `Saves the new version as a Google Doc. Your original, ${kept.name}, stays as it is.`
        : `Updates ${base.title} here and in Google Drive.`;

  return (
    <Sheet title={base ? 'Save your changes' : 'Save recipe'} onClose={onClose}>
      <SheetBody>
        {base && (
          <div className="mb-2.5">
            <Segmented label="Save changes to" hideLabel choices={CHOICES} value={as} onChange={setAs} />
          </div>
        )}
        {(!base || as === 'variation') && (
          <TextField label="Name" value={title} onChange={(e) => setTitle(e.target.value)} />
        )}
        {!base && (
          <StepperField className="mt-2" label="Servings it makes" value={servings} onChange={setServings} />
        )}
        <p className="mt-2.5 text-meta text-ink-muted">{note}</p>
      </SheetBody>
      <SheetFooter>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button
          className="flex-1"
          disabled={(!base || as === 'variation') && !title.trim()}
          onClick={() => onSave({ as: base ? as : 'new', title, servings })}
        >
          {thenLog ? 'Save, then log' : 'Save'}
        </Button>
      </SheetFooter>
    </Sheet>
  );
}

/** Two files to print from: the original, or the version with changes. */
export function PrintSheet({ files, onClose }: { files: PrintFile[]; onClose: () => void }) {
  return (
    <Sheet title="Print" description="You changed this recipe, so there are two to pick from. It opens in Google Drive, where you can print it." onClose={onClose}>
      <SheetBody>
        <ul className="mt-2 grid gap-2">
          {files.map((f) => {
            const Icon = f.note.endsWith('photo') ? ImageIcon : FileText;
            return (
              <li key={f.url}>
                <a
                  href={f.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={onClose}
                  className="flex min-h-14 items-center gap-3 rounded-control bg-surface px-3.5 py-2"
                >
                  <Icon className="h-5 w-5 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold">{f.name}</span>
                    <span className="block text-caption text-ink-muted">{f.note}</span>
                  </span>
                  <ExternalLink className="h-5 w-5 shrink-0 text-ink-muted" />
                </a>
              </li>
            );
          })}
        </ul>
      </SheetBody>
    </Sheet>
  );
}
