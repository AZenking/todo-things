import { ChevronLeft, Moon, Search, Sun } from "lucide-react"
import { useAppStore } from "@/store"

export function MobileToolbar() {
  const setMobileNavOpen = useAppStore((state) => state.setMobileNavOpen)
  const openSearch = useAppStore((state) => state.openSearch)
  const toggleTheme = useAppStore((state) => state.toggleTheme)
  const theme = useAppStore((state) => state.theme)

  return (
    <div className="mb-4 flex h-12 items-center justify-between md:hidden">
      <button
        type="button"
        onClick={() => setMobileNavOpen(true)}
        className="-ml-1 inline-flex h-11 items-center gap-0.5 rounded-md px-1.5 text-[17px] font-medium leading-6 text-accent outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ChevronLeft className="size-5" strokeWidth={2} />
        <span>列表</span>
      </button>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="搜索"
          className="inline-flex size-11 items-center justify-center rounded-md text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onClick={openSearch}
        >
          <Search className="size-5" strokeWidth={1.8} />
        </button>
        <button
          type="button"
          aria-label="切换主题"
          className="inline-flex size-11 items-center justify-center rounded-md text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onClick={toggleTheme}
        >
          {theme === "dark" ? (
            <Sun className="size-5" strokeWidth={1.8} />
          ) : (
            <Moon className="size-5" strokeWidth={1.8} />
          )}
        </button>
      </div>
    </div>
  )
}
