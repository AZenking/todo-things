import { cn } from "@todo-things/ui"

export function NewTaskGhost({
  label = "新建待办事项",
  onClick,
  className,
}: {
  label?: string
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 items-center rounded-md text-left text-[17px] font-normal leading-6 text-hint outline-none hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-6 md:text-[14px] md:leading-5",
        className,
      )}
    >
      <span className="flex h-[26px] w-11 shrink-0 items-center justify-center md:h-[21px] md:w-[22px]">
        <span className="inline-flex size-5 rounded-[4px] border-[1.5px] border-control md:size-[12px] md:rounded-[3px] md:border" />
      </span>
      <span>{label}</span>
    </button>
  )
}
