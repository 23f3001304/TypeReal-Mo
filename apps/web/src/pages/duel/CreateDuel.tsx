/**
 * "Create a duel" landing view shown when /duel has no roomCode in the URL.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppNav } from '../../components/app-nav';
import { Button } from '../../components/button';
import { Panel } from '../../components/panel';
import { ThemeWidget } from '../../components/theme-widget';
import { api } from '../../lib/api';
import { ModeConfigurator } from './ModeConfigurator';
import { defaultParams } from './options';
import type { DuelMode } from './types';
import styles from './Duel.module.css';

export function CreateDuel() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<DuelMode>('words');
  const [params, setParams] = useState<Record<string, unknown>>(() => defaultParams('words'));
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createDuel = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      const { match } = await api.createMatch({ mode, modeParams: params });
      navigate(`/duel/${match.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create duel.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className={styles.page}>
      <AppNav current="duel" />
      <main className={styles.createWrap}>
        <div className={styles.eyebrow}>duel</div>
        <h1 className={styles.title}>Challenge a friend.</h1>
        <p className={styles.sub}>
          Pick the track, create a private 1v1 room, then share the link.
        </p>

        <Panel className={styles.createPanel}>
          <ModeConfigurator
            mode={mode}
            modeParams={params}
            editable
            onChange={(nextMode, nextParams) => {
              setMode(nextMode);
              setParams(nextParams);
            }}
          />
          <div className={styles.createActions}>
            <Button variant="primary" onClick={createDuel} loading={creating}>
              {creating ? 'Creating...' : 'Create duel room'}
            </Button>
          </div>
        </Panel>

        {error && <div className={styles.error}>{error}</div>}
      </main>
      <ThemeWidget position="bottom-right" isLoggedIn />
    </div>
  );
}
