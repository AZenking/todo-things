import type { CSSProperties } from "react"
import { cn } from "./utils"

export type NavIconName =
  | "inbox"
  | "today"
  | "upcoming"
  | "anytime"
  | "someday"
  | "logbook"
  | "trash"
  | "area"

export function NavIcon({
  name,
  size = 24,
  className,
}: {
  name: NavIconName
  size?: number
  className?: string
}) {
  const svgProps = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    "aria-hidden": true as const,
    className: cn("shrink-0", className),
    style: { display: "block" } as CSSProperties,
  }
  switch (name) {
    case "inbox":
      return (
        <svg {...svgProps}>
          <rect x="2" y="2" width="20" height="20" rx="3" fill="#16aff5" />
          <path fill="#fff" d="M5 6h14v7h-3l-1 6H9l-1-6H5z" />
        </svg>
      )
    case "today":
      return (
        <svg {...svgProps}>
          <path
            fill="#ffcf00"
            d="M12 0l3.7 7.4 8.3 1.2-6 5.8 1.4 8.3-7.4-4-7.4 4L6 14.4 0 8.6l8.3-1.2z"
          />
        </svg>
      )
    case "upcoming":
      return (
        <svg {...svgProps}>
          <rect x="2" y="2" width="20" height="20" rx="4" fill="#ff1654" />
          <path fill="#fff" d="M4 7h16v12H4z" />
          <path stroke="#ff1654" strokeWidth="1" strokeDasharray="3 2" d="M6 10h13M6 13h13M6 16h13" />
        </svg>
      )
    case "anytime":
      return (
        <svg {...svgProps}>
          <path
            fill="#33a79f"
            d="M0 8l12-7 12 7-12 6zM0 11l12 6 12-6v3l-12 6-12-6zM0 16l12 6 12-6v2l-12 6-12-6z"
          />
        </svg>
      )
    case "area":
      // Four rounded tiles like the Things 3 area glyph.
      return (
        <svg {...svgProps}>
          <g fill="#7a899c">
            <rect x="2.5" y="2.5" width="8.5" height="8.5" rx="2.2" />
            <rect x="13" y="2.5" width="8.5" height="8.5" rx="2.2" />
            <rect x="2.5" y="13" width="8.5" height="8.5" rx="2.2" />
            <rect x="13" y="13" width="8.5" height="8.5" rx="2.2" />
          </g>
        </svg>
      )
    case "someday":
      return (
        <svg {...svgProps}>
          <path fill="#c4b56b" d="M1 3h22v5H1zM2 10h20v12H2z" />
          <path stroke="#fff" strokeWidth="2" d="M9 13h6" />
        </svg>
      )
    case "logbook":
      return (
        <svg {...svgProps}>
          <rect x="4" y="1" width="17" height="22" rx="3" fill="#41be57" />
          <path fill="none" stroke="#fff" strokeWidth="1.5" d="M6 4h12v18M8 12l3 3 5-7" />
        </svg>
      )
    case "trash":
      return (
        <svg
          {...svgProps}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7" />
        </svg>
      )
  }
}

export function ProgressRing({
  done,
  total,
  size = 16,
  className,
}: {
  done: number
  total: number
  size?: number
  className?: string
}) {
  const pct = total > 0 ? Math.max(0, Math.min(100, (done / total) * 100)) : 0
  const label = total > 0 ? `完成 ${done}/${total}` : "暂无任务"
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      role="img"
      aria-label={label}
      className={cn("shrink-0 overflow-visible", className)}
    >
      <title>{label}</title>
      <circle
        cx="10"
        cy="10"
        r="8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        opacity={pct > 0 ? 0.35 : 1}
      />
      {pct > 0 && (
        <circle
          cx="10"
          cy="10"
          r="4"
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          pathLength="100"
          strokeDasharray={`${pct} 100`}
          transform="rotate(-90 10 10)"
        />
      )}
    </svg>
  )
}
