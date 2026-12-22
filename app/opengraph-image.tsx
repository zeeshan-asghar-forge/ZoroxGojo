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
          background: '#000000',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '24px',
                background: '#1C1C1E',
                display: 'flex',
                overflow: 'hidden',
                position: 'relative',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: '50%',
                  background: '#FF9F0A',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 0,
                  bottom: 0,
                  width: '50%',
                  background: '#0A84FF',
                }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '28px', fontWeight: 800, letterSpacing: '-0.5px' }}>
                Zoro<span style={{ color: '#0A84FF' }}>x</span>Gojo
              </span>
              <span style={{ fontSize: '16px', color: 'rgba(235,235,245,0.6)' }}>{weekLabel}</span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              padding: '10px 20px',
              borderRadius: '999px',
              background: 'rgba(255,159,10,0.14)',
              border: '1px solid rgba(255,159,10,0.4)',
              color: '#FF9F0A',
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
              background: '#1C1C1E',
              border: '1px solid rgba(255,159,10,0.35)',
            }}
          >
            <span style={{ fontSize: '26px', fontWeight: 700, color: '#FF9F0A' }}>
              {nameA}
            </span>
            <span style={{ fontSize: '96px', fontWeight: 900, lineHeight: 1.05, marginTop: '12px', letterSpacing: '-2px' }}>
              {scoreA}
            </span>
            <span style={{ fontSize: '18px', color: 'rgba(235,235,245,0.6)', marginTop: '10px' }}>
              {daysA}/7 days logged
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              fontSize: '28px',
              fontWeight: 900,
              color: 'rgba(235,235,245,0.3)',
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
              background: '#1C1C1E',
              border: '1px solid rgba(10,132,255,0.35)',
            }}
          >
            <span style={{ fontSize: '26px', fontWeight: 700, color: '#0A84FF' }}>
              {nameB}
            </span>
            <span style={{ fontSize: '96px', fontWeight: 900, lineHeight: 1.05, marginTop: '12px', letterSpacing: '-2px' }}>
              {scoreB}
            </span>
            <span style={{ fontSize: '18px', color: 'rgba(235,235,245,0.6)', marginTop: '10px' }}>
              {daysB}/7 days logged
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '22px', fontWeight: 700 }}>{statusLine}</span>
          <span style={{ fontSize: '18px', color: 'rgba(235,235,245,0.6)' }}>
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
