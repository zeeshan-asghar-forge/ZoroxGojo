import type { PersonId } from './types';

/**
 * Theme-aware text color for a player. Fills, rings, and avatars should
 * keep using `profiles[pid].color` (the brand color); text on light
 * backgrounds needs the darker `--accent-*-text` variants to meet WCAG AA.
 */
export function playerTextColor(pid: PersonId): string {
  return pid === 'a' ? 'var(--player-a-ink)' : 'var(--player-b-ink)';
}
