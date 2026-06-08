import { type ButtonHTMLAttributes, type ReactNode } from 'react';
import styles from './styles.module.css';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  children: ReactNode;
}

export function Pill({ active = false, className, children, ...rest }: Props) {
  return (
    <button
      className={[styles.pill, className].filter(Boolean).join(' ')}
      data-active={active}
      {...rest}
    >
      {children}
    </button>
  );
}
