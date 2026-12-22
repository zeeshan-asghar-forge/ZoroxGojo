'use client';

import React from 'react';
import type { PersonId, Profile } from '@/lib/types';

interface PlayerAvatarProps {
  personId: PersonId;
  profile?: Profile;
  size?: number;
  /** Show first letter of the display name. */
  showInitial?: boolean;
}

/** Circular avatar tinted with the player's color from profiles.color. */
export function PlayerAvatar({ personId, profile, size = 36, showInitial = true }: PlayerAvatarProps) {
  const color = profile?.color ?? (personId === 'a' ? '#FF9F0A' : '#0A84FF');
  const initial = (profile?.display_name ?? (personId === 'a' ? 'A' : 'B')).trim().charAt(0).toUpperCase();

  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `color-mix(in srgb, ${color} 22%, transparent)`,
        color,
        border: `1.5px solid color-mix(in srgb, ${color} 55%, transparent)`,
      }}
    >
      {showInitial ? initial : null}
    </span>
  );
}
