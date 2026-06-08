/** Render a friend code as two 4-char chunks separated by a space. */
export function formatCode(code: string): string {
  if (code.length <= 4) return code;
  return `${code.slice(0, 4)} ${code.slice(4)}`;
}

/** Compact "expires in" string for invite rows. */
export function formatExpires(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'JUST NOW';
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}S`;
  const min = Math.floor(sec / 60);
  return `${min}M ${sec % 60}S`;
}

export const sectionVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.2, 0, 0, 1] as const } },
} as const;
