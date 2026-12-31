/**
 * `todo-things://` deep-link parsing (phase 4). Pure and injective: the Rust side only
 * forwards the raw URL string through the polled command queue; every validation lives
 * here so cold start and running-app paths share one code path.
 *
 * Supported:
 *   todo-things://add?title=...&notes=...   → create an Inbox task
 *   todo-things://show?view=today|inbox|upcoming|anytime|someday|logbook → focus + navigate
 *
 * Anything else parses to `{ kind: "invalid", reason }` — callers show feedback and
 * never crash. Values are decodeURIComponent-guarded and length-capped; the parsed
 * strings are plain data (no script execution anywhere).
 */

export const DEEP_LINK_SCHEME = "todo-things"
export const MAX_DEEP_LINK_TITLE = 500
export const MAX_DEEP_LINK_NOTES = 5000

const SHOW_VIEWS = ["today", "inbox", "upcoming", "anytime", "someday", "logbook"] as const

export type DeepLinkShowView = (typeof SHOW_VIEWS)[number]

export type DeepLinkAction =
  | { kind: "add"; title: string; notes: string }
  | { kind: "show"; view: DeepLinkShowView }
  | { kind: "invalid"; reason: string }

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, "%20"))
  } catch {
    return value
  }
}

function truncate(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value
}

export function parseDeepLink(rawUrl: string): DeepLinkAction {
  if (typeof rawUrl !== "string") return { kind: "invalid", reason: "链接不是文本" }
  const trimmed = rawUrl.trim()
  if (trimmed.length === 0) return { kind: "invalid", reason: "链接为空" }
  const prefix = `${DEEP_LINK_SCHEME}://`
  if (!trimmed.toLowerCase().startsWith(prefix)) {
    return { kind: "invalid", reason: `仅支持 ${DEEP_LINK_SCHEME}:// 链接` }
  }
  const rest = trimmed.slice(prefix.length)
  // URL()-parse the remainder with a borrowed https scheme for robust query handling;
  // the custom-scheme authority (`add`/`show`) arrives as the pathname here.
  let url: URL
  try {
    url = new URL(`https://placeholder/${rest}`)
  } catch {
    return { kind: "invalid", reason: "链接格式无法解析" }
  }
  const route = url.pathname.replace(/^\//, "").toLowerCase()
  const params = url.searchParams

  if (route === "add") {
    const title = safeDecode(params.get("title") ?? "").trim()
    if (title.length === 0) return { kind: "invalid", reason: "缺少任务标题（add 需要 title 参数）" }
    const notes = safeDecode(params.get("notes") ?? "").trim()
    return {
      kind: "add",
      title: truncate(title, MAX_DEEP_LINK_TITLE),
      notes: truncate(notes, MAX_DEEP_LINK_NOTES),
    }
  }

  if (route === "show") {
    const view = safeDecode(params.get("view") ?? "").toLowerCase()
    if (!SHOW_VIEWS.includes(view as DeepLinkShowView)) {
      return {
        kind: "invalid",
        reason: `未知视图「${view || "（空）"}」，支持：${SHOW_VIEWS.join("、")}`,
      }
    }
    return { kind: "show", view: view as DeepLinkShowView }
  }

  return { kind: "invalid", reason: `未知路由「${route}」，支持 add 与 show` }
}

/** Builds a `todo-things://` URL from typed parts (escaping handled by URLSearchParams). */
export function buildDeepLink(
  action: { kind: "add"; title: string; notes?: string } | { kind: "show"; view: DeepLinkShowView },
): string {
  if (action.kind === "add") {
    const params = new URLSearchParams()
    params.set("title", action.title)
    if (action.notes) params.set("notes", action.notes)
    return `${DEEP_LINK_SCHEME}://add?${params.toString()}`
  }
  return `${DEEP_LINK_SCHEME}://show?view=${action.view}`
}
