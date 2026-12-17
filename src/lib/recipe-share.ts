import type { RecipeText } from './recipe-doc';
import type { Recipe } from './recipe-types';

const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';

/**
 * The recipe as plain text for the phone's share menu. Only what the recipe
 * says: food preferences are never part of it.
 */
export function recipeToText({ title, facts, sections, steps }: RecipeText): string {
  const lines = [title, ''];
  lines.push(...facts.filter((f) => !f.startsWith('Whole recipe')), '');
  lines.push('Ingredients');
  sections.forEach(({ section, lines: items }, i) => {
    if (section) lines.push(...(i > 0 ? [''] : []), section);
    lines.push(...items);
  });
  if (steps.length > 0) {
    lines.push('', 'Steps');
    steps.forEach((s, i) =>
      lines.push(`${i + 1}. ${s.title ? `${s.title}. ` : ''}${s.text}`)
    );
  }
  return lines.join('\n');
}

function kindOf(mimeType: string): string {
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'photo';
  if (mimeType.includes('word')) return 'Word file';
  return 'Google Doc';
}

function fileUrl(id: string, mimeType: string): string {
  const safe = encodeURIComponent(id);
  return mimeType === GOOGLE_DOC_MIME
    ? `https://docs.google.com/document/d/${safe}/edit`
    : `https://drive.google.com/file/d/${safe}/view`;
}

export interface PrintFile {
  name: string;
  note: string;
  url: string;
}

/**
 * The files Print can open: the original the recipe was brought in from, and
 * the Doc KetoLog saved. Empty before either exists.
 */
export function printFiles(recipe: Recipe): PrintFile[] {
  const files: PrintFile[] = [];
  const { original, driveFileId } = recipe;
  if (original) {
    files.push({
      name: original.name,
      note: `Your original, ${kindOf(original.mimeType)}`,
      url: fileUrl(original.id, original.mimeType),
    });
  }
  if (driveFileId && (!original || recipe.edited)) {
    files.push({
      name: recipe.title,
      note: original ? 'With your changes, Google Doc' : 'Saved by KetoLog, Google Doc',
      url: fileUrl(driveFileId, GOOGLE_DOC_MIME),
    });
  }
  return files;
}
