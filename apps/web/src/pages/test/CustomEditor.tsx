/**
 * Custom-mode text editor. Shown while `customStarted` is false; flipping it
 * to true is what hands keystrokes off to the typing surface.
 */

import { Button } from '../../components/button';
import styles from './Test.module.css';

interface Props {
  text: string;
  onChange: (value: string) => void;
  onStart: () => void;
}

export function CustomEditor({ text, onChange, onStart }: Props) {
  return (
    <>
      <label className={styles.customLabel} htmlFor="custom-text">
        Paste any text. Standard scoring applies.
      </label>
      <textarea
        id="custom-text"
        className={styles.customInput}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        placeholder="The text you want to type..."
        autoFocus
      />
      <div className={styles.customActions}>
        <button
          className={styles.customClear}
          type="button"
          onClick={() => onChange('')}
          disabled={!text}
        >
          Clear
        </button>
        {text.trim().length > 0 && (
          <Button variant="primary" onClick={onStart}>
            Start typing →
          </Button>
        )}
      </div>
    </>
  );
}
