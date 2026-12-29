import * as React from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

export function Toaster({ theme = "light", ...props }: ToasterProps) {
  return (
    <Sonner
      theme={theme}
      position="bottom-center"
      offset={{ bottom: 56 }}
      mobileOffset={{ bottom: 88 }}
      duration={4500}
      style={
        {
          "--normal-bg": "var(--surface)",
          "--normal-text": "var(--text)",
          "--normal-border": "var(--line)",
          "--success-bg": "var(--surface)",
          "--success-text": "var(--text)",
          "--success-border": "var(--line)",
          "--error-bg": "var(--surface)",
          "--error-text": "var(--danger)",
          "--error-border": "var(--line)",
          "--border-radius": "10px",
          fontFamily:
            '"Avenir Next", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif',
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "!rounded-[10px] !border !border-line !bg-surface !text-ink !shadow-[0_8px_28px_rgb(15_23_42_/_16%)] !gap-2 !px-3 !py-2.5",
          title: "!text-[13px] !font-medium !text-ink",
          description: "!text-[12px] !leading-4 !text-muted",
          actionButton:
            "!h-7 !rounded-md !bg-button !px-2.5 !text-[13px] !font-medium !text-on-button",
          cancelButton: "!h-7 !rounded-md !bg-hover !px-2.5 !text-[13px] !text-ink",
        },
      }}
      {...props}
    />
  )
}
