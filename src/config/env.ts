/**
 * Centralized Environment Configuration for AShielder
 * Provides validated runtime configuration with safe production fallbacks.
 */

const isProd = import.meta.env.PROD;
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || (isProd ? '' : 'http://localhost:8000');

export const ENV = {
  /** Backend API base URL */
  API_BASE_URL: apiBaseUrl,
  API_REQUEST_BASE_URL: import.meta.env.VITE_LOCAL_API_PROXY ? '' : apiBaseUrl,

  /** MapTiler API Key (public client key) */
  MAPTILER_API_KEY: import.meta.env.VITE_MAPTILER_API_KEY || '',

  /** Map style URL (defaults to MapTiler Dataviz Dark) */
  MAP_STYLE_URL: import.meta.env.VITE_MAP_STYLE_URL || 'https://api.maptiler.com/maps/dataviz-dark/style.json',

  /** Demo / Offline mode toggle */
  GMAIL_PILOT: import.meta.env.VITE_GMAIL_PILOT === 'true',
  DEMO_MODE: import.meta.env.VITE_DEMO_MODE === 'true',
  LOCAL_DEMO: import.meta.env.VITE_GMAIL_PILOT !== 'true' && import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === 'true' &&
    typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(apiBaseUrl),

  /** Production build flag */
  IS_PROD: isProd,
} as const;

export default ENV;
