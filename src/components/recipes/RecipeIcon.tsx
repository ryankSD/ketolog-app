/** A lined page beside a fork: the Recipes page. */
export function RecipeIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M12.5 21H4.5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8M6 8h5M6 12h5M6 16h5M15.5 3v4.5a2.75 2.75 0 0 0 5.5 0V3M18.25 3v18" />
    </svg>
  );
}
