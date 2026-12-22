#!/usr/bin/env node
/**
 * End-to-end QA for the challenge system against a REAL running app + Supabase.
 * Never mocks Supabase. Requires the app to be running (npm run dev / npm start)
 * with the 002_challenges.sql migration applied.
 *
 * Usage:
 *   QA_BASE_URL=http://localhost:3000 PIN_A=123456 PIN_B=654321 node scripts/qa-challenges.mjs
 *   (or: npm run qa:challenges with the same env vars set)
 *
 * Exits 0 on success, 1 on any failure, 2 if credentials are missing.
 */

const BASE_URL = (process.env.QA_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const PIN_A = process.env.PIN_A;
const PIN_B = process.env.PIN_B;

if (!PIN_A || !PIN_B) {
  console.error(
    'Missing credentials. Set PIN_A and PIN_B (the two player PINs) and optionally QA_BASE_URL.\n' +
      'Example: QA_BASE_URL=http://localhost:3000 PIN_A=123456 PIN_B=654321 npm run qa:challenges'
  );
  process.exit(2);
}

let failures = 0;
let passes = 0;

function check(name, cond, detail = '') {
  if (cond) {
    passes += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeClient() {
  const cookies = new Map();
  return async function api(method, path, body) {
    const headers = { 'content-type': 'application/json' };
    const cookie = [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    if (cookie) headers.cookie = cookie;
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    for (const setCookie of res.headers.getSetCookie?.() ?? []) {
      const [pair] = setCookie.split(';');
      const eq = pair.indexOf('=');
      if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    let json = null;
    try {
      json = await res.json();
    } catch {
      // no JSON body
    }
    return { status: res.status, json };
  };
}

async function login(personId, pin) {
  const api = makeClient();
  const res = await api('POST', '/api/auth/login', { personId, pin });
  if (res.status !== 200) {
    throw new Error(`Login as ${personId} failed (${res.status}): ${JSON.stringify(res.json)}`);
  }
  return api;
}

async function fetchDataset() {
  const res = await fetch(`${BASE_URL}/api/challenges-data`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`challenges-data fetch failed: ${res.status}`);
  return res.json();
}

function findChallenge(data, id) {
  return data.challenges.find((c) => c.id === id);
}

function exercisesFor(data, challengeId) {
  return data.exercises.filter((e) => e.challenge_id === challengeId);
}

const RX = [
  { name: 'Push-ups', unit: 'reps', sets: 2, target: 1 },
  { name: 'Squats', unit: 'reps', sets: 1, target: 1 },
];
// 3 total sets per player; min gap between a player's own sets is 1*0.75s = 750ms.

async function main() {
  console.log(`QA target: ${BASE_URL}`);

  // sanity: server reachable
  const probe = await fetch(`${BASE_URL}/api/challenges-data`, { cache: 'no-store' }).catch(() => null);
  check('server reachable', !!probe && probe.ok, probe ? `status ${probe.status}` : 'fetch failed');
  if (!probe || !probe.ok) {
    console.error('Cannot reach the app. Start it with `npm run dev` or `npm start` first.');
    process.exit(1);
  }

  const viewer = makeClient();
  const a = await login('a', PIN_A);
  const b = await login('b', PIN_B);
  check('login as player A', true);
  check('login as player B', true);

  // ---- auth checks: viewer gets 401 on every write route ----
  console.log('\nAuth checks (viewer without session):');
  const fakeId = '00000000-0000-0000-0000-000000000000';
  const viewerWrites = [
    ['POST', '/api/challenges', { exercises: RX, durationHours: 24 }],
    ['POST', `/api/challenges/${fakeId}/respond`, { action: 'accept' }],
    ['POST', `/api/challenges/${fakeId}/cancel`, {}],
    ['POST', `/api/challenges/${fakeId}/sets`, { exerciseId: fakeId, setNumber: 1 }],
    ['DELETE', `/api/challenges/${fakeId}/sets`, undefined],
    ['POST', '/api/nudge', {}],
    ['GET', '/api/notifications', undefined],
  ];
  for (const [method, path, body] of viewerWrites) {
    const res = await viewer(method, path, body);
    check(`viewer ${method} ${path} -> 401`, res.status === 401, `got ${res.status}`);
  }

  // ---- flow 1: create -> reject ----
  console.log('\nFlow: create then reject');
  let res = await a('POST', '/api/challenges', {
    exercises: [{ name: 'Push-ups', unit: 'reps', sets: 1, target: 5 }],
    durationHours: 24,
    stake: 'QA reject',
  });
  check('A creates challenge', res.status === 201, `got ${res.status} ${JSON.stringify(res.json)}`);
  const rejectId = res.json?.challengeId;
  check('challenge id returned', !!rejectId);

  res = await a('POST', `/api/challenges/${rejectId}/respond`, { action: 'accept' });
  check('challenger cannot accept own challenge', res.status >= 400, `got ${res.status}`);

  res = await b('POST', `/api/challenges/${rejectId}/respond`, { action: 'reject' });
  check('B rejects challenge', res.status === 200, `got ${res.status} ${JSON.stringify(res.json)}`);

  let data = await fetchDataset();
  check('challenge status rejected', findChallenge(data, rejectId)?.status === 'rejected');

  // ---- flow 2: create -> cancel ----
  console.log('\nFlow: create then cancel');
  res = await b('POST', '/api/challenges', {
    exercises: [{ name: 'Squats', unit: 'reps', sets: 1, target: 5 }],
    durationHours: 12,
  });
  check('B creates challenge', res.status === 201, `got ${res.status}`);
  const cancelId = res.json?.challengeId;

  res = await a('POST', `/api/challenges/${cancelId}/cancel`, {});
  check('opponent cannot cancel (A tries on B\'s challenge)', res.status >= 400, `got ${res.status}`);
  res = await b('POST', `/api/challenges/${cancelId}/cancel`, {});
  check('challenger B cancels', res.status === 200, `got ${res.status} ${JSON.stringify(res.json)}`);

  data = await fetchDataset();
  check('challenge status cancelled', findChallenge(data, cancelId)?.status === 'cancelled');

  // ---- flow 3: accept + race ----
  console.log('\nFlow: accept and race to completion');
  res = await a('POST', '/api/challenges', {
    exercises: RX,
    durationHours: 6,
    stake: 'QA race',
  });
  check('A creates race challenge', res.status === 201, `got ${res.status} ${JSON.stringify(res.json)}`);
  const raceId = res.json?.challengeId;

  res = await a('POST', `/api/challenges/${raceId}/respond`, { action: 'accept' });
  check('challenger cannot self-accept', res.status >= 400, `got ${res.status}`);
  res = await b('POST', `/api/challenges/${raceId}/respond`, { action: 'accept' });
  check('B accepts challenge', res.status === 200, `got ${res.status} ${JSON.stringify(res.json)}`);

  data = await fetchDataset();
  const race = findChallenge(data, raceId);
  check('challenge is active', race?.status === 'active', `status=${race?.status}`);

  // ---- early tap rejection ----
  console.log('\nTiming rule:');
  data = await fetchDataset();
  const raceExs = exercisesFor(data, raceId);
  const firstEx = raceExs[0];
  res = await a('POST', `/api/challenges/${raceId}/sets`, {
    exerciseId: firstEx.id,
    setNumber: 1,
  });
  check('first set accepted (or timing-rejected if too fast)', res.status === 200 || res.status === 400, `got ${res.status}`);
  if (res.status === 200) {
    // immediately try the next set of the same exercise -> must be rejected (needs 750ms)
    res = await a('POST', `/api/challenges/${raceId}/sets`, {
      exerciseId: firstEx.id,
      setNumber: 2,
    });
    check('immediate second set rejected by timing rule', res.status === 400, `got ${res.status} ${JSON.stringify(res.json)}`);

    // undo the first set
    res = await a('DELETE', `/api/challenges/${raceId}/sets`, undefined);
    check('A undoes own last set', res.status === 200, `got ${res.status} ${JSON.stringify(res.json)}`);
  } else {
    console.log('    (first set was timing-rejected; waiting and retrying)');
    await sleep(1000);
    res = await a('POST', `/api/challenges/${raceId}/sets`, {
      exerciseId: firstEx.id,
      setNumber: 1,
    });
    check('first set accepted after waiting', res.status === 200, `got ${res.status} ${JSON.stringify(res.json)}`);
    res = await a('DELETE', `/api/challenges/${raceId}/sets`, undefined);
    check('A undoes own last set', res.status === 200, `got ${res.status} ${JSON.stringify(res.json)}`);
  }

  // ---- race: interleave A and B through all 3 sets ----
  console.log('\nRace completion (interleaved):');
  const order = [
    ['a', firstEx.id, 1],
    ['b', firstEx.id, 1],
    ['a', raceExs[1].id, 1],
    ['b', raceExs[1].id, 1],
    ['a', firstEx.id, 2],
    ['b', firstEx.id, 2],
  ];
  // A finishes on move 5 -> A should win; B's final set must fail.
  const clients = { a, b };
  for (const [who, exId, setNum] of order) {
    await sleep(900);
    const r = await clients[who]('POST', `/api/challenges/${raceId}/sets`, {
      exerciseId: exId,
      setNumber: setNum,
    });
    console.log(`    ${who.toUpperCase()} set ${setNum} -> ${r.status}`);
  }

  data = await fetchDataset();
  const finished = findChallenge(data, raceId);
  check('challenge completed', finished?.status === 'completed', `status=${finished?.status}`);
  check('exactly one winner recorded', !!finished?.winner_id, `winner=${finished?.winner_id}`);
  check('winner is player A (finished first)', finished?.winner_id === 'a', `winner=${finished?.winner_id}`);
  check('result is win', finished?.result === 'win', `result=${finished?.result}`);

  // B's last set after completion must not create a second winner
  const winners = data.challenges.filter(
    (c) => c.id === raceId && c.winner_id && c.result === 'win'
  );
  check('single win result row', winners.length === 1);

  // ---- nudge rate limit ----
  console.log('\nNudge rate limit:');
  res = await a('POST', '/api/nudge', {});
  check('first nudge accepted', res.status === 200, `got ${res.status} ${JSON.stringify(res.json)}`);
  res = await a('POST', '/api/nudge', {});
  check('second nudge within 1h rejected', res.status === 429, `got ${res.status}`);

  // ---- notifications readable by owner only ----
  console.log('\nNotifications:');
  res = await a('GET', '/api/notifications');
  check('A reads own notifications', res.status === 200, `got ${res.status}`);
  res = await viewer('GET', '/api/notifications');
  check('viewer cannot read notifications', res.status === 401, `got ${res.status}`);

  console.log(`\n${passes} passed, ${failures} failed.`);
  if (failures > 0) process.exit(1);
  console.log('All QA checks passed.');
}

main().catch((err) => {
  console.error('QA script crashed:', err);
  process.exit(1);
});
