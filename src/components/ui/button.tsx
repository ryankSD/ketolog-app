import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'soft' | 'danger' | 'danger-soft';
type Size = 'md' | 'sm';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent font-semibold text-on-accent hover:bg-accent-bright',
  secondary:
    'border border-line-strong bg-canvas/70 font-medium text-ink-soft hover:bg-raised',
  soft: 'bg-accent/15 font-semibold text-accent-ink hover:bg-accent/25',
  danger: 'bg-danger font-semibold text-white hover:bg-danger-bright',
  'danger-soft':
    'border border-danger/30 bg-danger/10 font-medium text-danger-ink hover:bg-danger/20',
};

/** md is for a screen's main actions; sm for actions inside a card */
const SIZES: Record<Size, string> = {
  md: 'min-h-12 rounded-xl px-4 text-sm',
  sm: 'min-h-11 rounded-lg px-3 text-xs',
};

function buttonClass(variant: Variant, size: Size, className: string): string {
  return `inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98] disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
}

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
      className={buttonClass(variant, size, className)}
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
  return <a className={buttonClass(variant, size, className)} {...props} />;
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Says what the button does, since it has no visible text */
  'aria-label': string;
  /** compact is 40×44px, for rows where several sit side by side */
  size?: 'md' | 'compact';
  tone?: 'default' | 'danger' | 'active';
}

const ICON_TONES = {
  default: 'text-ink-muted hover:bg-raised hover:text-ink',
  danger: 'text-ink-muted hover:bg-danger/15 hover:text-danger-bright',
  active: 'text-accent-bright hover:bg-accent/15',
};

export function IconButton({
  size = 'md',
  tone = 'default',
  className = '',
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center rounded-xl transition active:scale-95 disabled:opacity-40 ${
        size === 'md' ? 'h-12 w-12' : 'h-11 w-10'
      } ${ICON_TONES[tone]} ${className}`}
      {...props}
    />
  );
}
