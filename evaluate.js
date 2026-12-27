// Simulated-student evaluation. Run: node evaluate.js   (seeds fixed, runs in parallel)
// Students are NOT simulated with the model's own noise: a slip here changes a digit of the
// student's answer, and the slip rate is varied away from what the model assumes.
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { topics, Model, key, seeded, shuffle } from './engine.js';

const N = 400, MAX = 10;
const pick = (a, r) => a[Math.floor(r() * a.length)];
const slip = (ans, r) => { const d = r() < 0.5 ? 1 : -1; return typeof ans === 'number' ? Math.max(0, ans + d * pick([1, 10], r)) : r() < 0.5 || ans.d + d < 1 ? { n: ans.n + d, d: ans.d } : { n: ans.n, d: ans.d + d }; };
const drawStudent = (m, r) => { const nb = pick([0, 1, 1, 2, 2], r); const c = m.hyps.filter((h) => h.filter((i) => i > 0).length === nb); return pick(c, r); };

function run(topic, policy, slipRate, seed) {
  const r = seeded(seed), m = new Model(topic, { rng: seeded(seed + 1) });
  const right = new Array(MAX).fill(0); let fc = 0, fcOk = 0, stop = 0, stopOk = 0, base = 0;
  for (let s = 0; s < N; s++) {
    m.reset(); const h = drawStudent(m, r), order = shuffle(m.pool, r); let stopped = false;
    for (let i = 0; i < MAX; i++) {
      const q = policy === 'active' ? m.next().q : order[i];
      const truth = topic.answer(q, h), ans = r() < slipRate ? slip(truth, r) : truth;
      // Can the model name the student's next WRONG answer before seeing it? (from question 4 on)
      if (i >= 3 && key(ans) !== key(topic.correct(q))) { const f = m.forecast(q), w = f.filter((x) => !x.right).length; fc++; if (f[0].k === key(ans)) fcOk++; base += w ? 1 / w : 0; }
      m.observe(q, ans);
      const ok = String(m.top().h) === String(h); if (ok) right[i]++;
      if (!stopped && m.done(MAX)) { stopped = true; stop += i + 1; if (ok) stopOk++; }
    }
  }
  return { accuracyByQuestion: right.map((x) => +(x / N).toFixed(3)), nextWrongAnswer: +(fcOk / fc).toFixed(3), nextWrongAnswerGuess: +(base / fc).toFixed(3), wrongAnswersForecast: fc, questionsUntilStop: +(stop / N).toFixed(2), accuracyAtStop: +(stopOk / N).toFixed(3) };
}

// A mistake the model has never been told about: remove one rule, then simulate that student.
function unknown(topic, seed) {
  const r = seeded(seed); let flagged = 0, n = 0; const detail = {};
  topic.components.forEach((c, ci) => c.rules.forEach((rule, ri) => {
    if (rule.ok) return;
    const m = new Model(topic, { rng: seeded(seed + 1), drop: [`${c.id}.${rule.id}`] }); let f = 0; const reps = 40;
    for (let s = 0; s < reps; s++) { m.reset(); const h = topic.components.map((_, i) => (i === ci ? ri : 0)); const order = shuffle(m.pool, r);
      for (let i = 0; i < MAX; i++) { const q = s % 2 ? order[i] : m.next().q; const t = topic.answer(q, h); m.observe(q, r() < 0.05 ? slip(t, r) : t); }
      if (m.top().other) f++; }
    detail[`${c.id}.${rule.id}`] = f / reps; flagged += f; n += reps;
  }));
  return { flaggedAsUnknown: +(flagged / n).toFixed(3), detail };
}

const slipRates = [0, 0.05, 0.1, 0.2];
if (!isMainThread) {
  parentPort.on('message', ({ id, topic, kind, slipRate }) => parentPort.postMessage({ id, value: kind === 'unknown' ? unknown(topics[topic], 500) : run(topics[topic], kind, slipRate, 100) }));
} else {
  const jobs = Object.keys(topics).flatMap((topic) => [{ topic, kind: 'unknown' }, ...['active', 'random'].flatMap((kind) => slipRates.map((slipRate) => ({ topic, kind, slipRate })))]).map((j, id) => ({ ...j, id }));
  const out = { studentsPerCell: N, slipRates, topics: {} };
  for (const t of Object.values(topics)) out.topics[t.id] = { distinctStudents: new Model(t).hyps.length, active: {}, random: {} };
  const queue = [...jobs]; let left = jobs.length;
  const workers = Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 2)) }, () => new Worker(new URL(import.meta.url)));
  for (const w of workers) {
    const feed = () => { const j = queue.shift(); if (j) w.postMessage(j); };
    w.on('message', ({ id, value }) => {
      const j = jobs[id], o = out.topics[j.topic];
      if (j.kind === 'unknown') o.unknown = value; else o[j.kind][j.slipRate] = value;
      if (--left === 0) { writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(out, null, 2)); console.log('wrote results.json'); workers.forEach((x) => x.terminate()); } else feed();
    });
    feed();
  }
}
