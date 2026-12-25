import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function linearToSrgb(c: number): number {
  const v = Math.max(0, Math.min(1, c));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

function oklabToCssColor(L: number, a: number, b: number, alpha = 1): string {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const r = Math.round(linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * 255);
  const g = Math.round(linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * 255);
  const bl = Math.round(linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s) * 255);
  if (alpha >= 0.999) {
    return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
  }
  const aStr = Number(Math.max(0, Math.min(1, alpha)).toFixed(3));
  return `rgba(${r},${g},${bl},${aStr})`;
}

function parsePercentOrNum(raw: string): number {
  return raw.endsWith('%') ? parseFloat(raw) / 100 : parseFloat(raw);
}

function parseAngleToRad(raw: string): number {
  if (!raw || raw === 'none') return 0;
  if (raw.endsWith('rad')) return parseFloat(raw);
  if (raw.endsWith('turn')) return parseFloat(raw) * Math.PI * 2;
  if (raw.endsWith('grad')) return (parseFloat(raw) * Math.PI) / 200;
  return (parseFloat(raw) * Math.PI) / 180;
}

function convertModernColors(css: string): string {
  // oklch(L C H [/ alpha])
  let out = css.replace(
    /oklch\(\s*([^\s/]+)\s+([^\s/]+)\s+([^\s/)]+)(?:\s*\/\s*([^)]+))?\s*\)/gi,
    (_, lRaw: string, cRaw: string, hRaw: string, aRaw?: string) => {
      const L = parsePercentOrNum(lRaw);
      const C = parseFloat(cRaw);
      const H = parseAngleToRad(hRaw);
      const alpha = aRaw ? parsePercentOrNum(aRaw.trim()) : 1;
      if (Number.isNaN(L) || Number.isNaN(C) || Number.isNaN(H) || Number.isNaN(alpha)) {
        return _;
      }
      return oklabToCssColor(L, C * Math.cos(H), C * Math.sin(H), alpha);
    }
  );
  // oklab(L a b [/ alpha])
  out = out.replace(
    /oklab\(\s*([^\s/]+)\s+([^\s/]+)\s+([^\s/)]+)(?:\s*\/\s*([^)]+))?\s*\)/gi,
    (_, lRaw: string, aRaw: string, bRaw: string, alphaRaw?: string) => {
      const L = parsePercentOrNum(lRaw);
      const a = parseFloat(aRaw);
      const b = parseFloat(bRaw);
      const alpha = alphaRaw ? parsePercentOrNum(alphaRaw.trim()) : 1;
      if (Number.isNaN(L) || Number.isNaN(a) || Number.isNaN(b) || Number.isNaN(alpha)) {
        return _;
      }
      return oklabToCssColor(L, a, b, alpha);
    }
  );
  return out;
}

function unwrapCssLayers(css: string): string {
  let result = '';
  let i = 0;
  const len = css.length;

  while (i < len) {
    // Skip comments verbatim
    if (css[i] === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end === -1) {
        result += css.slice(i);
        break;
      }
      result += css.slice(i, end + 2);
      i = end + 2;
      continue;
    }

    if (css.startsWith('@layer', i) && (i === 0 || /[\s};]/.test(css[i - 1]))) {
      const semiIdx = css.indexOf(';', i);
      const braceIdx = css.indexOf('{', i);
      if (semiIdx !== -1 && (braceIdx === -1 || semiIdx < braceIdx)) {
        // Statement form: @layer base, utilities;
        i = semiIdx + 1;
        continue;
      }
      if (braceIdx !== -1) {
        // Block form: @layer name { ... }
        let depth = 0;
        let j = braceIdx;
        let inStr: string | null = null;
        while (j < len) {
          const ch = css[j];
          if (inStr) {
            if (ch === '\\') {
              j += 2;
              continue;
            }
            if (ch === inStr) inStr = null;
          } else {
            if (ch === '"' || ch === "'") {
              inStr = ch;
            } else if (ch === '/' && css[j + 1] === '*') {
              const endC = css.indexOf('*/', j + 2);
              if (endC === -1) {
                j = len;
                break;
              }
              j = endC + 2;
              continue;
            } else if (ch === '{') {
              depth++;
            } else if (ch === '}') {
              depth--;
              if (depth === 0) break;
            }
          }
          j++;
        }
        const inner = css.slice(braceIdx + 1, j);
        result += unwrapCssLayers(inner);
        i = j + 1;
        continue;
      }
    }

    result += css[i];
    i++;
  }
  return result;
}

function legacyCssCompatPlugin(): Plugin {
  return {
    name: 'legacy-css-compat',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type === 'asset' && item.fileName.endsWith('.css') && typeof item.source === 'string') {
          let css = item.source;
          // 1. Unwrap @layer blocks so Edge < 99 reads all Tailwind v4 styles
          css = unwrapCssLayers(css);
          // 2. Convert oklch/oklab colors to hex/rgba for Edge < 111
          css = convertModernColors(css);
          // 3. Avoid invalidating *, :before, :after rule if ::backdrop is unrecognized
          css = css.replace(/,\s*::backdrop/g, '');
          // 4. Add top/right/bottom/left fallbacks for inset: <value> (Edge < 87)
          css = css.replace(/(^|[;{\s])inset\s*:\s*([^;{}]+)(?=[;}])/g, (_, pre: string, val: string) => {
            const v = val.trim();
            return `${pre}top:${v};right:${v};bottom:${v};left:${v};inset:${v}`;
          });
          // 5. Fallback baseline for Tailwind v4 custom property defaults outside @supports
          css = `*,:before,:after{--tw-border-style:solid;--tw-translate-x:0;--tw-translate-y:0;--tw-translate-z:0;--tw-scale-x:1;--tw-scale-y:1;--tw-scale-z:1;--tw-space-y-reverse:0;--tw-space-x-reverse:0;--tw-divide-y-reverse:0;--tw-shadow:0 0 #0000;--tw-ring-shadow:0 0 #0000;--tw-inset-shadow:0 0 #0000;--tw-inset-ring-shadow:0 0 #0000;--tw-ring-offset-shadow:0 0 #0000;--tw-ring-offset-width:0px;--tw-ring-offset-color:#fff;}\n` + css;
          item.source = css;
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      legacyCssCompatPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: './',
          name: 'neobloc — Studio de vidéos 3D',
          short_name: 'neobloc',
          description: 'Studio 3D interactif utilisable hors ligne pour créer et exporter des vidéos animées style blocky.',
          theme_color: '#0F1115',
          background_color: '#0F1115',
          display: 'standalone',
          start_url: './',
          scope: './',
          lang: 'fr',
          icons: [
            {
              src: './pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      target: 'es2018',
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
