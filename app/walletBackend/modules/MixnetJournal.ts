import { filter, takeRight } from 'lodash';

export type MixnetJournalKind =
  'refused' | 'status' | 'retry' | 'restart' | 'offline';

export type MixnetJournalEntry = {
  readonly atMillis: number;
  readonly kind: MixnetJournalKind;
  readonly text: string;
};

/** A night of retries at the 60 s ceiling, each writing a few lines. */
export const MIXNET_JOURNAL_LIMIT = 1000;

const LOSS_WINDOW_MILLIS = 10 * 60 * 1000;

/** The Nym client's status changes this session, held in memory for the Mixnet Doctor. */
export class MixnetJournal {
  private entries: readonly MixnetJournalEntry[] = [];
  private listeners = new Set<() => void>();

  note(kind: MixnetJournalKind, text: string): void {
    this.entries = takeRight(
      [...this.entries, { atMillis: Date.now(), kind, text }],
      MIXNET_JOURNAL_LIMIT,
    );
    this.listeners.forEach(listener => listener());
  }

  list(): readonly MixnetJournalEntry[] {
    return this.entries;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  count(kind: MixnetJournalKind): number {
    return filter(this.entries, entry => entry.kind === kind).length;
  }

  recentLosses(nowMillis: number): number {
    return recentLossesOf(this.entries, nowMillis);
  }

  clear(): void {
    this.entries = [];
    this.listeners.forEach(listener => listener());
  }
}

export const mixnetJournal = new MixnetJournal();

export function recentLossesOf(
  entries: readonly MixnetJournalEntry[],
  nowMillis: number,
): number {
  return filter(
    entries,
    entry =>
      entry.kind === 'retry' &&
      nowMillis - entry.atMillis <= LOSS_WINDOW_MILLIS,
  ).length;
}

export function listJournal(): readonly MixnetJournalEntry[] {
  return mixnetJournal.list();
}

export function subscribeJournal(listener: () => void): () => void {
  return mixnetJournal.subscribe(listener);
}
