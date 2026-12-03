import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv, type ProxyOptions} from 'vite';

export default defineConfig(({command, mode, isPreview}) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const backend = env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';
  const useApiProxy = command === 'serve' && !isPreview &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(backend);
  const apiProxy: ProxyOptions = {
    target: backend.replace('://localhost', '://127.0.0.1'),
    bypass(request) {
      const address = request.socket.remoteAddress;
      if (address !== '127.0.0.1' && address !== '::1' && address !== '::ffff:127.0.0.1') {
        return false;
      }
    },
  };

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    optimizeDeps: {
      exclude: ['maplibre-gl']
    },
    define: {
      'import.meta.env.VITE_LOCAL_API_PROXY': JSON.stringify(useApiProxy),
      // Prevent injection of blocked/restricted MapTiler key and URL that triggers 403 AJAXError
      ...(process.env.VITE_MAP_STYLE_URL?.includes('zYKYSrqBLdICoKctGogc') || process.env.VITE_MAPTILER_API_KEY === 'zYKYSrqBLdICoKctGogc' ? {
        'import.meta.env.VITE_MAP_STYLE_URL': JSON.stringify('https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'),
        'import.meta.env.VITE_MAPTILER_API_KEY': JSON.stringify(''),
      } : {}),
    },
    server: {
      proxy: useApiProxy ? {
        '^/api(?:/|$)': apiProxy,
        '^/(?:health|healthz|readyz)(?:\\?|$)': apiProxy,
      } : undefined,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
