/** A recipe as plain text, ready to print or save as a document. */
export interface RecipeText {
  title: string;
  /** Short lines for the top, such as "Serving size: 2" */
  facts: string[];
  sections: Array<{ section: string; lines: string[] }>;
  steps: Array<{ title: string; text: string }>;
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ESCAPES[c]);

/** HTML that Google Drive turns into a Doc. */
export function buildRecipeHtml({
  title,
  facts,
  sections,
  steps,
}: RecipeText): string {
  const ingredients = sections
    .map(
      ({ section, lines }) =>
        (section ? `<h3>${escape(section)}</h3>` : '') +
        `<ul>${lines.map((line) => `<li>${escape(line)}</li>`).join('')}</ul>`
    )
    .join('');
  const method = steps
    .map(
      (step) =>
        `<li>${step.title ? `<b>${escape(step.title)}.</b> ` : ''}${escape(step.text)}</li>`
    )
    .join('');
  return (
    `<html><head><meta charset="utf-8"><title>${escape(title)}</title></head><body>` +
    `<h1>${escape(title)}</h1>` +
    facts.map((fact) => `<p>${escape(fact)}</p>`).join('') +
    `<h2>Ingredients</h2>${ingredients}` +
    (method ? `<h2>Steps</h2><ol>${method}</ol>` : '') +
    '</body></html>'
  );
}
