/**
 * Helpers shared by the theme editor: building the public-share URL and a
 * clipboard-write with a `<textarea>` fallback for browsers that block the
 * async clipboard API in non-HTTPS contexts.
 */

export function publicThemeUrl(id: string): string {
  if (typeof window === 'undefined') return `/themes/shared/${id}`;
  return new URL(`/themes/shared/${id}`, window.location.origin).toString();
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // fall through to the selection fallback
    }
  }
  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  document.execCommand('copy');
  document.body.removeChild(input);
}
