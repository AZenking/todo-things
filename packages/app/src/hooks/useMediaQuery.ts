import { useEffect, useState } from "react"

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  )
  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    onChange()
    mql.addEventListener("change", onChange)
    return () => mql.removeEventListener("change", onChange)
  }, [query])
  return matches
}

/**
 * Phone width: the exact negation of Tailwind's `md` breakpoint (`width >= 48rem`), so JS
 * and the stylesheet agree at any browser default font size. rem in a media query follows
 * the browser default font size, not the root element's, hence 48rem rather than 768px.
 */
export function useIsMobile(): boolean {
  return useMediaQuery("(width < 48rem)")
}
