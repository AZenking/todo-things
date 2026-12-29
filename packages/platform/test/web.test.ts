import { describe, expect, it, vi } from "vitest"
import { createWebPlatform, THEME_STORAGE_KEY } from "../src"

function fakeDocument() {
  const classes = new Set<string>()
  const docElement = {
    classList: {
      toggle(name: string, force?: boolean) {
        if (force) classes.add(name)
        else classes.delete(name)
        return classes.has(name)
      },
    },
    ownerDocument: {
      visibilityState: "visible" as DocumentVisibilityState,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      createElement: vi.fn(() => ({ href: "", download: "", click: vi.fn() })),
    },
  }
  return { docElement, classes }
}

describe("web platform", () => {
  it("reads and writes the theme preference under the existing key", () => {
    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value)
      },
    }
    const platform = createWebPlatform({ storage, document: null, window: null })
    expect(platform.getTheme()).toBe("light")
    platform.setTheme("dark")
    expect(data.get(THEME_STORAGE_KEY)).toBe("dark")
    expect(platform.getTheme()).toBe("dark")
    expect(THEME_STORAGE_KEY).toBe("todo-things-v3-theme")
  })

  it("toggles the dark class and survives storage errors", () => {
    const { docElement, classes } = fakeDocument()
    const platform = createWebPlatform({
      storage: {
        getItem: () => {
          throw new Error("blocked")
        },
        setItem: () => {
          throw new Error("blocked")
        },
      },
      document: { documentElement: docElement } as unknown as Document,
      window: null,
    })
    expect(platform.getTheme()).toBe("light")
    expect(() => platform.setTheme("dark")).not.toThrow()
    platform.applyTheme("dark")
    expect(classes.has("dark")).toBe(true)
    platform.applyTheme("light")
    expect(classes.has("dark")).toBe(false)
  })

  it("marks desktop kind explicitly", () => {
    const platform = createWebPlatform({ kind: "desktop", storage: null, document: null, window: null })
    expect(platform.kind).toBe("desktop")
    expect(platform.isDesktop).toBe(true)
    const web = createWebPlatform({ storage: null, document: null, window: null })
    expect(web.kind).toBe("web")
    expect(web.isDesktop).toBe(false)
  })
})
