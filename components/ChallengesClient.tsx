'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { EmptyState } from './ui/EmptyState';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { useToast } from './ToastProvider';
import { useChallengesData } from '@/hooks/useChallengesData';
import { useSession } from './SessionContext';
import { SegmentedControl } from './ui/SegmentedControl';
import { Button } from './ui/Button';
import { PlayerAvatar } from './ui/PlayerAvatar';
import { PinSheet } from './PinSheet';
import { ChallengeBuilderSheet } from './sheets/ChallengeBuilderSheet';
import type { ChallengesDataset } from '@/lib/challenges-data';
import type { FitnessDataset } from '@/lib/data';
import type { Challenge, PersonId } from '@/lib/types';
import { playerTextColor } from '@/lib/player-colors';

type Tab = 'active' | 'inbox' | 'history';

const TABS: { value: Tab; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'inbox', label: 'Inbox' },
  { value: 'history', label: 'History' },
];

function statusLabel(ch: Challenge): string {
  switch (ch.status) {
    case 'completed':
      return ch.result === 'draw' ? 'Draw' : 'Completed';
    case 'expired':
      return 'Expired';
    case 'rejected':
      return 'Declined';
    case 'cancelled':
      return 'Cancelled';
    default:
      return ch.status;
  }
}

function ChallengeRow({
  challenge,
  dataset,
  me,
  index,
  onDelete,
}: {
  challenge: Challenge;
  dataset: FitnessDataset;
  me: PersonId | null;
  index: number;
  onDelete?: () => void;
}) {
  const profiles = dataset.profiles;
  const other = challenge.challenger_id === me ? challenge.opponent_id : challenge.challenger_id;
  const otherProfile = profiles[other];
  const canDelete =
    !!onDelete && challenge.status === 'pending' && challenge.challenger_id === me;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03 }}
      className="flex items-center gap-1"
    >
      <Link
        href={`/challenges/${challenge.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-[16px] px-3.5 py-3 transition active:scale-[0.99]"
        style={{ background: 'var(--bg-card)' }}
      >
        <PlayerAvatar personId={other} profile={otherProfile} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            {challenge.title}
          </p>
          <p className="truncate text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            {challenge.challenger_id === me ? 'You challenged' : `${otherProfile?.display_name ?? 'Friend'} challenged you`}
            {challenge.stake ? ` · ${challenge.stake}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{
              background: 'var(--bg-fill)',
              color:
                challenge.status === 'active'
                  ? 'var(--accent-ui-ink)'
                  : challenge.status === 'completed' && challenge.winner_id === me
                    ? 'var(--success-text)'
                    : 'var(--text-secondary)',
            }}
          >
            {statusLabel(challenge)}
          </span>
          <ChevronRight className="h-4 w-4" style={{ color: 'var(--text-tertiary)' }} strokeWidth={1.75} aria-hidden="true" />
        </div>
      </Link>
      {canDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete challenge: ${challenge.title}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-90"
          style={{ color: 'var(--destructive)' }}
        >
          <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </motion.div>
  );
}

export function ChallengesClient({
  initialData,
  initialChallenges,
  initialSessionPersonId,
}: {
  initialData: FitnessDataset;
  initialChallenges: ChallengesDataset | null;
  initialSessionPersonId: PersonId | null;
}) {
  const router = useRouter();
  const { pushToast } = useToast();
  const { personId } = useSession();
  const me = personId ?? initialSessionPersonId;
  const { dataset: challenges, refetch } = useChallengesData(initialChallenges);
  const [tab, setTab] = useState<Tab>('active');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Challenge | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/challenges/${deleteTarget.id}/cancel`, { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        pushToast({ variant: 'error', title: data.error?.message ?? 'Could not delete challenge.' });
        return;
      }
      pushToast({ variant: 'success', title: 'Challenge deleted.' });
      setDeleteTarget(null);
      refetch();
      router.refresh();
    } catch {
      pushToast({ variant: 'error', title: 'Network error. Try again.' });
    } finally {
      setDeleting(false);
    }
  };

  const lists = useMemo(() => {
    const all = challenges?.challenges ?? [];
    const involving = (c: Challenge) =>
      !me || c.challenger_id === me || c.opponent_id === me;
    return {
      active: all.filter((c) => c.status === 'active' && involving(c)),
      inbox: all.filter(
        (c) =>
          c.status === 'pending' &&
          (!me || c.challenger_id === me || c.opponent_id === me)
      ),
      history: all.filter(
        (c) =>
          ['completed', 'rejected', 'cancelled', 'expired'].includes(c.status) &&
          involving(c)
      ),
    };
  }, [challenges, me]);

  const current = lists[tab];

  const openBuilder = () => {
    if (!me) {
      setPinOpen(true);
      return;
    }
    setBuilderOpen(true);
  };

  const h2h = challenges?.headToHead;
  const streaks = challenges?.streaks;
  const profiles = initialData.profiles;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1
          className="font-bold leading-[1.15]"
          style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em', fontSize: 'clamp(1.75rem, 1.2rem + 2.4vw, 2.125rem)' }}
        >
          Challenges
        </h1>
        <Button variant="primary" onClick={openBuilder} className="!w-auto px-4">
          <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          New
        </Button>
      </div>

      {/* Head-to-head header card */}
      {h2h && (
        <section
          className="rounded-[20px] px-4 py-3.5"
          style={{
            background: 'var(--bg-card)',
            border: '0.5px solid var(--separator)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex items-center justify-between text-[14px] font-semibold">
            <span style={{ color: playerTextColor('a') }}>{profiles.a.display_name}</span>
            <span className="text-[12px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
              Head to head
            </span>
            <span style={{ color: playerTextColor('b') }}>{profiles.b.display_name}</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[15px] tabular-nums" style={{ color: 'var(--text-primary)' }}>
            <span>{h2h.a.wins}W · {h2h.a.draws}D · {h2h.a.losses}L</span>
            <span className="text-[12px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
              {streaks && (streaks.a > 0 || streaks.b > 0)
                ? `${streaks.a > streaks.b ? profiles.a.display_name : profiles.b.display_name} streak ×${Math.max(streaks.a, streaks.b)}`
                : 'No streaks yet'}
            </span>
            <span>{h2h.b.wins}W · {h2h.b.draws}D · {h2h.b.losses}L</span>
          </div>
        </section>
      )}

      <SegmentedControl
        ariaLabel="Challenge filter"
        options={TABS}
        value={tab}
        onChange={setTab}
      />

      <div className="flex flex-col gap-2">
        {current.length === 0 && (
          <EmptyState
            kind="challenges"
            title={
              tab === 'active'
                ? 'No active challenges'
                : tab === 'inbox'
                  ? 'No pending challenges'
                  : 'No finished challenges yet'
            }
            body={
              tab === 'active'
                ? 'Challenge your friend to a workout race.'
                : tab === 'inbox'
                  ? 'New challenges from your friend show up here.'
                  : 'Completed, declined, and expired challenges are kept here.'
            }
            action={
              tab !== 'history' ? (
                <Button variant="tonal" onClick={openBuilder} className="!w-auto px-5">
                  New challenge
                </Button>
              ) : undefined
            }
          />
        )}
        {current.map((c, i) =>
          challenges ? (
            <ChallengeRow
              key={c.id}
              challenge={c}
              dataset={initialData}
              me={me}
              index={i}
              onDelete={() => setDeleteTarget(c)}
            />
          ) : null
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete challenge?"
        message={
          deleteTarget
            ? `This withdraws "${deleteTarget.title}". This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete"
        destructive
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
      <PinSheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onSuccess={() => {
          setPinOpen(false);
          setBuilderOpen(true);
        }}
        profiles={[profiles.a, profiles.b]}
      />
      <ChallengeBuilderSheet
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        onSent={() => {
          refetch();
          router.refresh();
        }}
      />
    </div>
  );
}
