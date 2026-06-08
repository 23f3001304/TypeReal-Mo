import { type HTMLAttributes, type ReactNode } from 'react';
import styles from './styles.module.css';

interface Props extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Panel({ className, children, ...rest }: Props) {
  return (
    <div className={[styles.panel, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </div>
  );
}
