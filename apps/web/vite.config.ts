import path from "node:path"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { VitePWA } from "vite-plugin-pwa"

// 部署路径由 `vite build --base=<path>` 决定，不要在这里写死。
// 本地开发与预览使用根路径；GitHub Pages 用 `pnpm build:web:pages` 以 /todo-things/ 前缀构建。
// VitePWA 会从 base 推导清单的 start_url、scope、清单链接和 Service Worker 注册路径，
// index.html 里的根路径资源引用也会由 Vite 自动加上前缀。
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Todo Things",
        short_name: "Todo Things",
        description: "Things 3 风格的个人任务管理工具",
        lang: "zh-CN",
        theme_color: "#FFFFFF",
        background_color: "#FFFFFF",
        display: "standalone",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // 相对 sw.js 自身位置解析，子路径部署时同样落到 base 目录下
        navigateFallback: "index.html",
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "../../packages/app/src"),
    },
    dedupe: ["react", "react-dom"],
  },
  server: {
    port: 5173,
  },
})
