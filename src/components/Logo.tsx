export function LogoMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 32 32">
      <path d="M4 22a12 11 0 0 1 24 0z" fill="currentColor" />
      <circle cx="16" cy="7.2" fill="var(--color-copper)" r="2.1" />
      <line
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.5"
        x1="3"
        x2="29"
        y1="26"
        y2="26"
      />
    </svg>
  )
}

export function LogoFull({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className ?? ''}`}>
      <LogoMark className="size-7 shrink-0" />
      <span className="font-display text-xl leading-none">CaterFoodex</span>
    </span>
  )
}
