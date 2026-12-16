import { ImageResponse } from 'next/og';
import { connection } from 'next/server';
import { fetchPublicFitnessDataset } from '@/lib/data';
import { formatWeekRange, getCurrentWeekStart } from '@/lib/dates';

export const alt = 'ZoroxGojo — Current Week Fitness Scoreboard';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default async function Image() {
  await connection();

  let nameA = 'Zeeshan';
  let nameB = 'Friend';
  let scoreA = 0;
  let scoreB = 0;
  let daysA = 0;
  let daysB = 0;
  let weekLabel = formatWeekRange(getCurrentWeekStart(new Date()));
  let statusLine = 'Weekly Fitness Arena · Asia/Karachi';

  try {
    const dataset = await fetchPublicFitnessDataset();
    nameA = dataset.profiles.a.display_name;
    nameB = dataset.profiles.b.display_name;
    scoreA = dataset.currentWeek.scores.a.total;
    scoreB = dataset.currentWeek.scores.b.total;
    daysA = dataset.currentWeek.scores.a.loggedDays;
    daysB = dataset.currentWeek.scores.b.loggedDays;
    weekLabel = formatWeekRange(dataset.currentWeek.weekStart);

    if (dataset.currentWeek.winner === 'a') {
      statusLine = `${nameA} leads by ${dataset.currentWeek.pointGap} pts`;
    } else if (dataset.currentWeek.winner === 'b') {
      statusLine = `${nameB} leads by ${dataset.currentWeek.pointGap} pts`;
    } else {
      statusLine = `Tied at ${scoreA} pts`;
    }
  } catch {
    // Graceful fallback if OG preview is rendered before DB/env setup
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          background: 'linear-gradient(135deg, #07080b 0%, #0f131d 55%, #121022 100%)',
          color: '#f4f6fa',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #a3e635, #a78bfa)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#07080b',
                fontSize: '22px',
                fontWeight: 900,
              }}
            >
              ZG
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '28px', fontWeight: 800 }}>ZoroxGojo</span>
              <span style={{ fontSize: '16px', color: '#94a3b8' }}>{weekLabel}</span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              padding: '10px 20px',
              borderRadius: '999px',
              background: 'rgba(163, 230, 53, 0.14)',
              border: '1px solid rgba(163, 230, 53, 0.4)',
              color: '#bef264',
              fontSize: '18px',
              fontWeight: 700,
            }}
          >
            In progress
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '28px',
          }}
        >
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              padding: '36px',
              borderRadius: '28px',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(163, 230, 53, 0.35)',
            }}
          >
            <span style={{ fontSize: '26px', fontWeight: 700, color: '#bef264' }}>
              {nameA}
            </span>
            <span style={{ fontSize: '96px', fontWeight: 900, lineHeight: 1.05, marginTop: '12px' }}>
              {scoreA}
            </span>
            <span style={{ fontSize: '18px', color: '#94a3b8', marginTop: '10px' }}>
              {daysA}/7 days logged
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              fontSize: '28px',
              fontWeight: 900,
              color: '#64748b',
            }}
          >
            VS
          </div>

          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              padding: '36px',
              borderRadius: '28px',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(167, 139, 250, 0.35)',
            }}
          >
            <span style={{ fontSize: '26px', fontWeight: 700, color: '#c4b5fd' }}>
              {nameB}
            </span>
            <span style={{ fontSize: '96px', fontWeight: 900, lineHeight: 1.05, marginTop: '12px' }}>
              {scoreB}
            </span>
            <span style={{ fontSize: '18px', color: '#94a3b8', marginTop: '10px' }}>
              {daysB}/7 days logged
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '22px', fontWeight: 700 }}>{statusLine}</span>
          <span style={{ fontSize: '18px', color: '#94a3b8' }}>
            Weekly Fitness Arena
          </span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
