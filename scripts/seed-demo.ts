import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { addDaysToDateString, getKarachiDateString } from '../lib/dates';
import { WORKOUT_PRESETS } from '../lib/constants';

function loadLocalEnvFile() {
  for (const fileName of ['.env.local', '.env']) {
    const fullPath = path.join(process.cwd(), fileName);
    if (!fs.existsSync(fullPath)) continue;
    const raw = fs.readFileSync(fullPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error(
      'Refusing to run scripts/seed-demo.ts when NODE_ENV is "production".'
    );
    process.exit(1);
  }

  loadLocalEnvFile();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment / .env.local.'
    );
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const todayStr = getKarachiDateString(new Date());
  const totalDays = 21; // 3 weeks of demo data

  const dailyLogsPayload: Array<Record<string, unknown>> = [];
  const workoutsPayload: Array<Record<string, unknown>> = [];

  for (let offset = totalDays - 1; offset >= 0; offset--) {
    const dateStr = addDaysToDateString(todayStr, -offset);

    // Person A ('a'): consistent 6/7 days per week
    if (offset % 7 !== 3) {
      dailyLogsPayload.push({
        person_id: 'a',
        log_date: dateStr,
        steps: 7200 + ((offset * 650) % 5500),
        water_liters: Number((2.0 + ((offset % 4) * 0.5)).toFixed(2)),
        sleep_hours: offset % 5 === 0 ? 6.5 : 7.5 + (offset % 2) * 0.5,
        weight_kg: Number((76.2 - (totalDays - offset) * 0.05).toFixed(2)),
        calories_burned: 380 + ((offset * 45) % 260),
        mood: ((offset % 3) + 3) as 3 | 4 | 5,
        notes: offset === 0 ? 'Feeling sharp for this week.' : null,
      });

      if (offset % 2 === 0) {
        workoutsPayload.push({
          person_id: 'a',
          log_date: dateStr,
          type: WORKOUT_PRESETS[offset % 5],
          duration_min: 35 + ((offset * 7) % 35),
          intensity: ((offset % 3) + 3) as 3 | 4 | 5,
          calories: 290 + ((offset * 30) % 210),
          note: 'Demo seeded session',
        });
      }
    }

    // Person B ('b'): strong workouts & hydration
    if (offset % 6 !== 2) {
      dailyLogsPayload.push({
        person_id: 'b',
        log_date: dateStr,
        steps: 6800 + ((offset * 790) % 6200),
        water_liters: Number((2.25 + ((offset % 3) * 0.5)).toFixed(2)),
        sleep_hours: 7.0 + (offset % 3) * 0.5,
        weight_kg: Number((71.8 - (totalDays - offset) * 0.04).toFixed(2)),
        calories_burned: 410 + ((offset * 50) % 300),
        mood: ((offset % 4) + 2) as 2 | 3 | 4 | 5,
        notes: offset === 1 ? 'Solid evening cardio!' : null,
      });

      if (offset % 2 === 1 || offset === 0) {
        workoutsPayload.push({
          person_id: 'b',
          log_date: dateStr,
          type: WORKOUT_PRESETS[(offset + 2) % 8],
          duration_min: 40 + ((offset * 9) % 45),
          intensity: ((offset % 2) + 4) as 4 | 5,
          calories: 340 + ((offset * 35) % 240),
          note: 'Demo seeded session',
        });
      }
    }
  }

  console.log(`Seeding ${dailyLogsPayload.length} daily_logs and ${workoutsPayload.length} workouts...`);

  const { error: logError } = await supabase
    .from('daily_logs')
    .upsert(dailyLogsPayload, { onConflict: 'person_id,log_date' });

  if (logError) {
    console.error('Failed to upsert demo daily_logs:', logError.message);
    process.exit(1);
  }

  // Clear previously seeded demo workouts before inserting fresh demo workouts
  await supabase.from('workouts').delete().eq('note', 'Demo seeded session');

  const { error: workoutError } = await supabase
    .from('workouts')
    .insert(workoutsPayload);

  if (workoutError) {
    console.error('Failed to insert demo workouts:', workoutError.message);
    process.exit(1);
  }

  console.log('Demo fitness data seeded successfully for the last 3 weeks!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
