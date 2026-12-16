import type { ReactNode, Ref } from 'react';

interface TopBarProps {
  title: string;
  /** The page's real heading, when the title shows something else */
  pageName?: string;
  back?: ReactNode;
  actions: ReactNode;
  barRef?: Ref<HTMLElement>;
  className?: string;
}

/** The title and main buttons. Stays at the top on every screen. */
export function TopBar({
  title,
  pageName,
  back,
  actions,
  barRef,
  className = '',
}: TopBarProps) {
  const Title = pageName ? 'h2' : 'h1';
  return (
    <header
      ref={barRef}
      className={`sticky top-0 z-6 flex h-(--bar-h) items-center justify-between bg-air pr-1.5 pt-(--safe-t) wide:pr-3 ${
        back ? 'pl-1.5' : 'pl-5 wide:pl-8'
      } ${className}`}
    >
      {pageName && <h1 className="sr-only">{pageName}</h1>}
      <div className="flex min-w-0 items-center gap-1">
        {back}
        <Title className="truncate text-title font-bold">{title || ' '}</Title>
      </div>
      <nav aria-label="App" className="flex shrink-0">
        {actions}
      </nav>
    </header>
  );
}
