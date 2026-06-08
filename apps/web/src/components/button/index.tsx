import { type ButtonHTMLAttributes, type ReactNode } from 'react';
import styles from './styles.module.css';

type Variant = 'default' | 'primary';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  children: ReactNode;
}

export function Button({ variant = 'default', loading = false, disabled, className, children, ...rest }: Props) {
  const cls = [
    styles.button,
    variant === 'primary' && styles.primary,
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      className={cls}
      disabled={disabled || loading}
      data-loading={loading ? 'true' : undefined}
      aria-busy={loading || undefined}
      {...rest}
    >
      {children}
    </button>
  );
}
