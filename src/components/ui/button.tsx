import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'on-surface' | 'danger' | 'danger-soft';
type Size = 'md' | 'sm';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent/90',
  secondary: 'bg-surface text-ink hover:bg-line/60',
  // secondary, for use inside a surface-colored panel
  'on-surface': 'bg-field text-ink hover:bg-line/60',
  danger: 'bg-over text-on-water hover:bg-over/90',
  'danger-soft': 'bg-surface text-danger hover:bg-line/60',
};

/** md is for a screen's main actions; sm for actions inside a section */
const SIZES: Record<Size, string> = {
  md: 'min-h-13 px-4 text-body',
  sm: 'min-h-12 px-3.5 text-meta',
};

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-control font-semibold transition duration-150 active:scale-[0.97] disabled:opacity-50';

interface StyleProps {
  variant?: Variant;
  size?: Size;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: StyleProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    />
  );
}

/** A link that looks like a button, e.g. Google sign-in. */
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: StyleProps & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      className={`${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    />
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Says what the button does, since it has no visible text */
  'aria-label': string;
  tone?: 'default' | 'danger';
}

const ICON_TONES = {
  default: 'text-ink',
  danger: 'text-danger',
};

/** A 48px icon button. */
export function IconButton({
  tone = 'default',
  className = '',
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={`inline-grid h-12 w-12 shrink-0 place-items-center rounded-control transition duration-150 hover:bg-ink/8 active:scale-95 active:bg-ink/12 disabled:opacity-50 ${ICON_TONES[tone]} ${className}`}
      {...props}
    />
  );
}
