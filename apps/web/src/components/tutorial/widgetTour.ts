import { TEST_SURFACE_START_INDEX } from './constants';
import type { PrepareContext } from './types';

/** Wait for a DOM element to appear, with a timeout. */
export function waitForElement(selector: string, timeoutMs = 600): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const start = Date.now();
    const tick = () => {
      const el = document.querySelector<HTMLElement>(selector);
      if (el) return resolve(el);
      if (Date.now() - start > timeoutMs) return resolve(null);
      window.requestAnimationFrame(tick);
    };
    tick();
  });
}

export function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function dispatchThemeWidgetTourEvent(
  type: 'tr:theme-widget-open' | 'tr:theme-widget-close' | 'tr:theme-widget-tab',
  detail?: { tab?: 'theme' | 'surface' },
) {
  window.dispatchEvent(new CustomEvent(type, { detail }));
}

/** Open the floating theme widget if it isn't already. */
export async function ensureWidgetOpen() {
  if (document.querySelector('[data-tour="theme-widget-panel"]')) return;
  dispatchThemeWidgetTourEvent('tr:theme-widget-open');
  if (await waitForElement('[data-tour="theme-widget-panel"]', 900)) {
    await delay(180);
    return;
  }

  const toggle = document.querySelector<HTMLElement>('[data-tour="theme-widget-toggle"]');
  toggle?.click();
  await waitForElement('[data-tour="theme-widget-panel"]', 900);
  await delay(180);
}

/** Make sure the widget is open and on the theme tab. */
export async function ensureThemeTab() {
  dispatchThemeWidgetTourEvent('tr:theme-widget-open', { tab: 'theme' });
  await ensureWidgetOpen();
  const themeTab = document.querySelector<HTMLElement>('[data-tour="theme-widget-tab-theme"]');
  if (themeTab?.getAttribute('aria-pressed') === 'true') return;
  dispatchThemeWidgetTourEvent('tr:theme-widget-tab', { tab: 'theme' });
  themeTab?.click();
  await waitForElement('[data-tour="theme-widget-themes"]', 900);
  await delay(180);
}

/** Make sure the widget is open and on the surface tab. */
export async function ensureSurfaceTab() {
  dispatchThemeWidgetTourEvent('tr:theme-widget-open', { tab: 'surface' });
  await ensureWidgetOpen();
  const surfaceTab = document.querySelector<HTMLElement>('[data-tour="theme-widget-tab-surface"]');
  if (surfaceTab?.getAttribute('aria-pressed') === 'true') return;
  dispatchThemeWidgetTourEvent('tr:theme-widget-tab', { tab: 'surface' });
  surfaceTab?.click();
  await waitForElement('[data-tour="theme-widget-size"]', 900);
  await delay(180);
}

export async function ensureSurfaceTabOnTest(context: PrepareContext) {
  if (context.pathname !== '/test') {
    context.navigateWithinTutorial('/test', TEST_SURFACE_START_INDEX);
    return;
  }
  await ensureSurfaceTab();
}

/** Close the theme widget if it's open. */
export async function ensureWidgetClosed() {
  if (!document.querySelector('[data-tour="theme-widget-panel"]')) return;
  dispatchThemeWidgetTourEvent('tr:theme-widget-close');
  const toggle = document.querySelector<HTMLElement>('[data-tour="theme-widget-toggle"]');
  if (document.querySelector('[data-tour="theme-widget-panel"]')) toggle?.click();
  await delay(280);
}
