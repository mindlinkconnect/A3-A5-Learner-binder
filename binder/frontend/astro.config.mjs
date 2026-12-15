import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import node from '@astrojs/node';
import path from 'path';
import { loadEnv } from 'vite';
// The app domain and its app subdomains (binder., family., …). Astro 7 builds Astro.url and request.url only from
// hosts listed here; any other Host or X-Forwarded-Host falls back to localhost.
const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');
const APP_DOMAIN = env.PUBLIC_APP_DOMAIN || 'localhost';
// Hosts outside the app domain (PUBLIC_LOGIN_HOST, PUBLIC_APP_HOSTS: e.g. Railway's), trusted the same way.
const OTHER_HOSTS = new Set([env.PUBLIC_LOGIN_HOST, ...(env.PUBLIC_APP_HOSTS || '').split(',').map((p) => p.split('=')[1]?.trim())].filter(Boolean));
export default defineConfig({
  devToolbar: {
    enabled: false
  },
  security: {
    allowedDomains: [{ hostname: APP_DOMAIN }, { hostname: `*.${APP_DOMAIN}` }, ...[...OTHER_HOSTS].map((hostname) => ({ hostname }))],
  },
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
  server: {
    host: '0.0.0.0',
    port: 4321,
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      // @tracker/ui is a link to admin/frontend/src/ui: keep its files under node_modules, so its imports (react, ...)
      // resolve from this app's node_modules, the same copy this app's own files use.
      preserveSymlinks: true,
      alias: {
        '@': path.resolve('./src')
      }
    },
    optimizeDeps: {
      include: ["@headlessui/react","@mui/material/Tooltip","@tanstack/react-query","axios","clsx","date-fns","framer-motion","graphql","i18next","lucide-react","react","react-i18next","socket.io-client","tailwind-merge","zustand","zustand/middleware"],
      exclude: ['@tracker/ui'],
    },
    // Shipped as source (TypeScript, .astro): built with the app, not loaded as a ready package.
    ssr: { noExternal: ['@tracker/ui'] },
    server: {
      allowedHosts: [
        'localhost',
        '.localhost',
      ],
    },
  }
});