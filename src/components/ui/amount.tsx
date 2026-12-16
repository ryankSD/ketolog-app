/**
 * A large number with its decimal and unit set smaller, so "37.4" takes little
 * more room than "37".
 */
export function Amount({ text, unit = '' }: { text: string; unit?: string }) {
  const point = text.indexOf('.');
  const whole = point < 0 ? text : text.slice(0, point);
  const rest = (point < 0 ? '' : text.slice(point)) + unit;
  return (
    <>
      {whole}
      {rest && <small>{rest}</small>}
    </>
  );
}
