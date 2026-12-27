// Misrule engine: Bayesian diagnosis of systematic arithmetic mistakes.
// No dependencies. Used unchanged by the web page, the tests and the evaluation.

// ---------- helpers ----------
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const lcm = (a, b) => (a * b) / gcd(a, b);
const F = (n, d) => (d === 0 ? null : { n, d });

export const key = (ans) => {
  if (ans === null || ans === undefined) return 'none';
  if (typeof ans === 'number') return String(ans);
  const s = ans.d < 0 ? -1 : 1, g = gcd(ans.n, ans.d);
  return `${(s * ans.n) / g}/${(s * ans.d) / g}`;
};
export const show = (ans) => (typeof ans === 'number' ? String(ans) : ans.d === 1 ? `${ans.n}` : `${ans.n}/${ans.d}`);

// Accepts "5/6", "-1/2" or "3". Returns null when it is not an answer.
export function parseAnswer(topicId, text) {
  const t = String(text).trim().replace(/\s+/g, '').replace('−', '-');
  if (/^-?\d{1,6}$/.test(t)) return topicId === 'fractions' ? { n: +t, d: 1 } : +t;
  const m = topicId === 'fractions' && t.match(/^(-?\d{1,6})\/(\d{1,6})$/);
  return m && +m[2] !== 0 ? { n: +m[1], d: +m[2] } : null;
}

// ---------- topic 1: fractions ----------
const sgn = (p) => (p.op === '+' ? 1 : -1);
const addWord = (p) => (p.op === '+' ? 'add' : 'subtract');

const fractions = {
  id: 'fractions',
  name: 'Fractions',
  components: [
    {
      id: 'addsub', name: 'Adding and subtracting', uses: (p) => p.op === '+' || p.op === '-',
      rules: [
        { id: 'ok', ok: true, name: 'Uses a common denominator correctly', f: (p) => F(p.a * p.d + sgn(p) * p.c * p.b, p.b * p.d) },
        {
          id: 'across', name: 'Adds tops and bottoms separately', f: (p) => F(p.a + sgn(p) * p.c, p.b + sgn(p) * p.d),
          steps: (p) => [`${addWord(p)} the tops: ${p.a} ${p.op} ${p.c} = ${p.a + sgn(p) * p.c}`, `${addWord(p)} the bottoms: ${p.b} ${p.op} ${p.d} = ${p.b + sgn(p) * p.d}`],
          breaks: 'Try it on 1/2 + 1/2. Tops make 2, bottoms make 4, so the answer is 2/4, which is one half. You added a half and nothing changed.',
          fix: 'The bottom number is the size of the piece, not an amount. Cut both fractions into same-size pieces first, then count the pieces.',
          pic: { op: '+', a: 1, b: 2, c: 1, d: 2 },
        },
        {
          id: 'lcmkeep', name: 'Finds the common denominator, forgets to change the tops', f: (p) => F(p.a + sgn(p) * p.c, lcm(p.b, p.d)),
          steps: (p) => [`common denominator of ${p.b} and ${p.d}: ${lcm(p.b, p.d)}`, `${addWord(p)} the old tops: ${p.a} ${p.op} ${p.c} = ${p.a + sgn(p) * p.c}`],
          breaks: 'Try it on 1/2 + 1/3. The rule gives 2/6, which is one third. The answer is smaller than the half you started with.',
          fix: 'When the bottom is multiplied, the top has to be multiplied by the same number. 1/2 becomes 3/6, not 1/6.',
          pic: { op: '+', a: 1, b: 2, c: 1, d: 3 },
        },
        {
          id: 'bigger', name: 'Copies the bigger denominator, leaves the tops alone', f: (p) => F(p.a + sgn(p) * p.c, Math.max(p.b, p.d)),
          steps: (p) => [`keep the bigger bottom: ${Math.max(p.b, p.d)}`, `${addWord(p)} the tops: ${p.a} ${p.op} ${p.c} = ${p.a + sgn(p) * p.c}`],
          breaks: 'Try it on 1/2 + 1/4. The rule gives 2/4, which is one half. The quarter disappeared.',
          fix: 'Halves and quarters are different sizes. Turn 1/2 into 2/4 first, then add the 1/4.',
          pic: { op: '+', a: 1, b: 2, c: 1, d: 4 },
        },
        {
          id: 'mulbottom', name: 'Adds the tops, multiplies the bottoms', f: (p) => F(p.a + sgn(p) * p.c, p.b * p.d),
          steps: (p) => [`${addWord(p)} the tops: ${p.a} ${p.op} ${p.c} = ${p.a + sgn(p) * p.c}`, `multiply the bottoms: ${p.b} × ${p.d} = ${p.b * p.d}`],
          breaks: 'Try it on 1/2 + 1/2. The rule gives 2/4, which is one half. Two halves should make a whole.',
          fix: 'Multiplying the bottoms is a fine way to get a common denominator, but each top must be multiplied as well.',
          pic: { op: '+', a: 1, b: 2, c: 1, d: 2 },
        },
        {
          id: 'crossadd', name: 'Scales the tops, then adds the bottoms', f: (p) => F(p.a * p.d + sgn(p) * p.c * p.b, p.b + p.d),
          steps: (p) => [`cross-multiply the tops: ${p.a}×${p.d} ${p.op} ${p.c}×${p.b} = ${p.a * p.d + sgn(p) * p.c * p.b}`, `add the bottoms: ${p.b} + ${p.d} = ${p.b + p.d}`],
          breaks: 'Try it on 1/3 + 1/3. The rule gives 6/6, a whole. Two thirds is not a whole.',
          fix: 'Your tops are right. They were scaled to pieces of size b × d, so that product is the bottom number.',
          pic: { op: '+', a: 1, b: 3, c: 1, d: 3 },
        },
      ],
    },
    {
      id: 'mul', name: 'Multiplying', uses: (p) => p.op === '×',
      rules: [
        { id: 'ok', ok: true, name: 'Multiplies tops and bottoms', f: (p) => F(p.a * p.c, p.b * p.d) },
        {
          id: 'keepdenom', name: 'Makes a common denominator and keeps it', f: (p) => { const L = lcm(p.b, p.d); return F((p.a * L / p.b) * (p.c * L / p.d), L); },
          steps: (p) => { const L = lcm(p.b, p.d); return [`common denominator: ${L}`, `multiply the tops: ${p.a * L / p.b} × ${p.c * L / p.d}`, `keep ${L} underneath`]; },
          breaks: 'Try it on 1/2 × 1/2. The rule gives 1/2. But half of a half is a quarter.',
          fix: 'Keeping the denominator belongs to adding. When you multiply, the pieces get smaller, so the bottoms multiply too.',
          pic: { op: '×', a: 1, b: 2, c: 1, d: 2 },
        },
        {
          id: 'cross', name: 'Cross-multiplies as if dividing', f: (p) => F(p.a * p.d, p.b * p.c),
          steps: (p) => [`first top × second bottom: ${p.a} × ${p.d} = ${p.a * p.d}`, `first bottom × second top: ${p.b} × ${p.c} = ${p.b * p.c}`],
          breaks: 'Try it on 1/2 × 1/2. The rule gives 2/2, a whole. Half of a half cannot be more than a half.',
          fix: 'Crossing over is for dividing. To multiply, go straight across: top × top, bottom × bottom.',
          pic: { op: '×', a: 1, b: 2, c: 1, d: 2 },
        },
        {
          id: 'addbottom', name: 'Multiplies the tops, adds the bottoms', f: (p) => F(p.a * p.c, p.b + p.d),
          steps: (p) => [`multiply the tops: ${p.a} × ${p.c} = ${p.a * p.c}`, `add the bottoms: ${p.b} + ${p.d} = ${p.b + p.d}`],
          breaks: 'Try it on 1/3 × 1/3. The rule gives 1/6. Cut a square in thirds both ways and there are 9 pieces, not 6.',
          fix: 'Cutting thirds into thirds makes 3 × 3 pieces, so the bottoms multiply.',
          pic: { op: '×', a: 1, b: 3, c: 1, d: 3 },
        },
      ],
    },
    {
      id: 'div', name: 'Dividing', uses: (p) => p.op === '÷',
      rules: [
        { id: 'ok', ok: true, name: 'Flips the second fraction and multiplies', f: (p) => F(p.a * p.d, p.b * p.c) },
        {
          id: 'flipfirst', name: 'Flips the first fraction instead of the second', f: (p) => F(p.b * p.c, p.a * p.d),
          steps: (p) => [`flip the first: ${p.b}/${p.a}`, `multiply: ${p.b}/${p.a} × ${p.c}/${p.d}`],
          breaks: 'Try it on 1/2 ÷ 1/4. The rule gives 2/4, a half. But two quarters fit inside a half, so the answer is 2.',
          fix: 'You are asking how many of the second fraction fit in the first. The second one is the one that flips.',
          pic: { op: '÷', a: 1, b: 2, c: 1, d: 4 },
        },
        {
          id: 'noflip', name: 'Multiplies straight across without flipping', f: (p) => F(p.a * p.c, p.b * p.d),
          steps: (p) => [`tops: ${p.a} × ${p.c} = ${p.a * p.c}`, `bottoms: ${p.b} × ${p.d} = ${p.b * p.d}`],
          breaks: 'Try it on 1/2 ÷ 1/2. The rule gives 1/4. Anything divided by itself is 1.',
          fix: 'Flip the second fraction before multiplying. Dividing by a half is the same as doubling.',
          pic: { op: '÷', a: 1, b: 2, c: 1, d: 2 },
        },
        {
          id: 'flipboth', name: 'Flips both fractions', f: (p) => F(p.b * p.d, p.a * p.c),
          steps: (p) => [`flip both: ${p.b}/${p.a} and ${p.d}/${p.c}`, `multiply: ${p.b * p.d}/${p.a * p.c}`],
          breaks: 'Try it on 1/2 ÷ 1/2. The rule gives 4. Anything divided by itself is 1.',
          fix: 'Only the second fraction flips. The first one is the amount you are sharing out, so it stays.',
          pic: { op: '÷', a: 1, b: 2, c: 1, d: 2 },
        },
        {
          id: 'keepdenom', name: 'Divides the tops, keeps the common denominator', f: (p) => { const L = lcm(p.b, p.d); return F(p.a * L / p.b, (p.c * L / p.d) * L); },
          steps: (p) => { const L = lcm(p.b, p.d); return [`common denominator: ${L}`, `divide the tops: ${p.a * L / p.b} ÷ ${p.c * L / p.d}`, `keep ${L} underneath`]; },
          breaks: 'Try it on 2/4 ÷ 1/4. The rule gives 2/4. But two single quarters fit inside two quarters, so the answer is 2.',
          fix: 'Once the pieces are the same size, you are only counting them. The denominator has done its job and drops out.',
          pic: { op: '÷', a: 2, b: 4, c: 1, d: 4 },
        },
      ],
    },
  ],
  pool() {
    const out = [], ds = [2, 3, 4, 5, 6, 8, 9, 10];
    for (const op of ['+', '-', '×', '÷'])
      for (const b of ds) for (const d of ds)
        for (let a = 1; a < b && a < 6; a++) for (let c = 1; c < d && c < 6; c++) {
          if (gcd(a, b) > 1 || gcd(c, d) > 1 || b * d > 60) continue;
          if (op === '-' && (b <= d || a <= c || a * d <= c * b)) continue;
          out.push({ op, a, b, c, d });
        }
    return out;
  },
  text: (p) => `${p.a}/${p.b} ${p.op} ${p.c}/${p.d}`,
  correct(p) { return this.components.find((c) => c.uses(p)).rules[0].f(p); },
  answer(p, chosen) { const i = this.components.findIndex((c) => c.uses(p)); return this.components[i].rules[chosen[i]].f(p); },
};

// ---------- topic 2: column subtraction ----------
// One procedure with three switches. Every combination is a different "student".
function columnSubtract(X, Y, borrow, zero, across) {
  const t = String(X).split('').reverse().map(Number);
  const b = String(Y).padStart(t.length, '0').split('').reverse().map(Number);
  const orig = [...t], out = [];
  for (let i = 0; i < t.length; i++) {
    if (orig[i] === 0 && b[i] > 0 && zero !== 'ok') { out.push(zero === 'n' ? b[i] : 0); continue; }
    if (t[i] >= b[i]) { out.push(t[i] - b[i]); continue; }
    if (borrow === 'smaller') { out.push(b[i] - t[i]); continue; }
    if (borrow === 'zero') { out.push(0); continue; }
    out.push(t[i] + 10 - b[i]);
    if (borrow === 'nodec') continue;
    let j = i + 1;
    while (j < t.length && t[j] <= 0) {
      if (across === 'ok') t[j] = 9;
      if (across === 'stop9') { t[j] = 9; j = -1; break; }
      j++;
    }
    if (j > 0 && j < t.length) t[j] -= 1;
  }
  return Number(out.reverse().join(''));
}

const subtraction = {
  id: 'subtraction',
  name: 'Column subtraction',
  components: [
    {
      id: 'borrow', name: 'When the top digit is too small', uses: () => true,
      rules: [
        { id: 'ok', ok: true, name: 'Borrows correctly' },
        { id: 'smaller', name: 'Takes the smaller digit from the bigger one', steps: () => ['in each column, find the smaller digit', 'take it from the bigger one, whichever is on top'], breaks: 'Try it on 21 − 19. The rule gives 18. But 19 + 18 is 37, not 21.', fix: 'The top number is what you have. If a column does not have enough ones, open up a ten from the next column.' },
        { id: 'nodec', name: 'Borrows ten but never pays it back', steps: () => ['add ten to the top digit', 'leave the next column as it was'], breaks: 'Try it on 21 − 19. The rule gives 12. But 19 + 12 is 31: ten appeared from nowhere.', fix: 'The ten came from the next column, so that column now has one less.' },
        { id: 'zero', name: 'Writes 0 when the top digit is too small', steps: () => ['top digit too small, so nothing can be taken', 'write 0'], breaks: 'Try it on 21 − 19. The rule gives 10. But 19 + 10 is 29, not 21.', fix: 'You cannot take 9 from 1, but you can take it from 11. Open up one of the tens.' },
      ],
    },
    {
      id: 'zero', name: 'When the top digit is 0', uses: () => true,
      rules: [
        { id: 'ok', ok: true, name: 'Treats 0 like any other digit' },
        { id: 'n', name: 'Says 0 − n is n', steps: () => ['top digit is 0', 'copy down the bottom digit'], breaks: 'Try it on 20 − 3. The rule gives 23. You took 3 away and ended with more.', fix: 'Zero ones means you have none to give. Open up a ten, so it becomes 10 − n.' },
        { id: 'z', name: 'Says 0 − n is 0', steps: () => ['top digit is 0', 'nothing there, so write 0'], breaks: 'Try it on 20 − 3. The rule gives 20. You took 3 away and nothing changed.', fix: 'Zero ones means you have none to give. Open up a ten, so it becomes 10 − n.' },
      ],
    },
    {
      id: 'across', name: 'When borrowing from a 0', uses: () => true,
      rules: [
        { id: 'ok', ok: true, name: 'Borrows through the 0 correctly' },
        { id: 'skip', name: 'Skips over the 0 and leaves it as 0', steps: () => ['next digit is 0, so jump to the one after', 'the 0 stays a 0'], breaks: 'Try it on 205 − 8. The rule gives 107. But 107 + 8 is 115, not 205.', fix: 'Opening a hundred gives ten tens. One goes to the ones column, so nine stay behind: the 0 becomes 9.' },
        { id: 'stop9', name: 'Turns the 0 into 9 and stops there', steps: () => ['next digit is 0, so make it 9', 'the hundreds stay as they were'], breaks: 'Try it on 205 − 8. The rule gives 297. That is more than you started with.', fix: 'The nine tens came from a hundred, so the hundreds column has one less.' },
      ],
    },
  ],
  pool() {
    const out = [];
    for (let x = 21; x < 1000; x += (x < 100 ? 3 : 7)) for (let y = 4; y < x; y += (x < 100 ? 5 : 23)) if (x - y > 5) out.push({ op: '-', x, y });
    for (const h of [2, 3, 4, 5, 6, 7, 8]) for (const u of [0, 1, 2, 3, 4]) for (const y of [8, 26, 47, 59, 135, 168]) out.push({ op: '-', x: h * 100 + u, y });
    return out;
  },
  text: (p) => `${p.x} − ${p.y}`,
  correct: (p) => p.x - p.y,
  answer(p, ch) { const r = this.components.map((c, i) => c.rules[ch[i]].id); return columnSubtract(p.x, p.y, ...r); },
};

export const topics = { fractions, subtraction };

// ---------- the model ----------
export const PARAMS = {
  follow: 0.92,      // chance a student applies their own rule faithfully
  lapse: 0.04,       // chance they get it right anyway
  wrongSpace: 60,    // number of plausible one-off wrong answers
  bugPenalty: 0.35,  // prior odds multiplier for every extra wrong rule
  otherPrior: 0.04,  // prior on "a mistake that is not in my library"
  otherRight: 0.4,   // how often such a student is still right
};

export class Model {
  constructor(topic, { rng = Math.random, params = {}, poolSize = 220, drop = [] } = {}) {
    this.topic = topic; this.p = { ...PARAMS, ...params }; this.rng = rng;
    const comps = topic.components;
    // every combination of rules, one per component
    let combos = [[]];
    for (const c of comps) combos = combos.flatMap((h) => c.rules.map((r, i) => (drop.includes(`${c.id}.${r.id}`) ? null : [...h, i])).filter(Boolean));
    // Ask only questions every rule can answer.
    const usable = topic.pool().filter((q) => combos.every((h) => topic.answer(q, h) !== null));
    this.pool = shuffle(usable, rng).slice(0, poolSize);
    // Merge combinations that no question can tell apart, keeping the simplest.
    const bugs = (h) => h.filter((i) => i > 0).length;
    combos.sort((a, b) => bugs(a) - bugs(b));
    const seen = new Map();
    for (const h of combos) {
      const sig = usable.map((q) => key(topic.answer(q, h))).join('|');
      if (!seen.has(sig)) seen.set(sig, h);
    }
    this.hyps = [...seen.values()];
    this.table = new Map();
    this.prior = this.hyps.map((h) => Math.pow(this.p.bugPenalty, bugs(h)));
    const s = this.prior.reduce((a, b) => a + b, 0);
    this.prior = this.prior.map((w) => (w / s) * (1 - this.p.otherPrior));
    this.prior.push(this.p.otherPrior); // last entry: "not in my library"
    this.reset();
  }
  reset() { this.w = [...this.prior]; this.history = []; }

  predictions(q) {
    const id = this.topic.text(q);
    if (!this.table.has(id)) this.table.set(id, { right: key(this.topic.correct(q)), says: this.hyps.map((h) => key(this.topic.answer(q, h))) });
    return this.table.get(id);
  }
  // P(answer | hypothesis i, question)
  like(q, i, k) {
    const { right, says } = this.predictions(q), P = this.p;
    if (i === this.hyps.length) return k === right ? P.otherRight : (1 - P.otherRight) / P.wrongSpace;
    const stray = 1 - P.follow - P.lapse;
    return (k === says[i] ? P.follow : 0) + (k === right ? P.lapse : 0) + (k !== says[i] && k !== right ? stray / P.wrongSpace : 0);
  }
  observe(q, ans) {
    const k = key(ans);
    this.w = normalise(this.w.map((w, i) => w * this.like(q, i, k)));
    this.history.push({ q, ans, k });
  }
  // Distribution over the student's next answer.
  forecast(q) {
    const { right, says } = this.predictions(q);
    return [...new Set([right, ...says])].map((k) => ({ k, right: k === right, p: this.w.reduce((s, w, i) => s + w * this.like(q, i, k), 0) })).sort((a, b) => b.p - a.p);
  }
  // Expected information gain, in bits, from asking q.
  gain(q) {
    const { right, says } = this.predictions(q);
    const ks = [...new Set([right, ...says])], mix = new Array(ks.length + 1).fill(0);
    let cond = 0;
    this.w.forEach((w, i) => {
      if (w < 1e-7) return;
      let rest = 1, h = 0;
      ks.forEach((k, j) => { const p = this.like(q, i, k); rest -= p; mix[j] += w * p; if (p > 0) h -= p * Math.log2(p); });
      rest = Math.max(rest, 1e-12); mix[ks.length] += w * rest; h -= rest * Math.log2(rest);
      cond += w * h;
    });
    return mix.reduce((s, p) => (p > 0 ? s - p * Math.log2(p) : s), 0) - cond;
  }
  next() {
    const asked = new Set(this.history.map((h) => this.topic.text(h.q)));
    let best = null, bg = -1;
    for (const q of this.pool) { if (asked.has(this.topic.text(q))) continue; const g = this.gain(q); if (g > bg) { bg = g; best = q; } }
    return { q: best, gain: bg };
  }
  // Marginal belief in every rule of every component.
  beliefs() {
    return this.topic.components.map((c, ci) => ({ component: c, rules: c.rules.map((r, ri) => ({ rule: r, p: this.hyps.reduce((s, h, i) => s + (h[ci] === ri ? this.w[i] : 0), 0) })) }));
  }
  get other() { return this.w[this.w.length - 1]; }
  top() { let b = 0; this.w.forEach((w, i) => { if (w > this.w[b]) b = i; }); return { i: b, p: this.w[b], other: b === this.hyps.length, h: this.hyps[b] || null }; }
  diagnosis() {
    const t = this.top();
    return { ...t, bugs: t.other ? [] : t.h.map((ri, ci) => ({ component: this.topic.components[ci], rule: this.topic.components[ci].rules[ri] })).filter((x) => !x.rule.ok) };
  }
  done(limit = 10, sure = 0.9) { return this.history.length >= limit || this.top().p >= sure; }
}

// Class view. Learns how common each rule set is in this class (EM on the mixture
// weights, smoothed towards the prior), then diagnoses each student with that.
export function diagnoseClass(model, questions, rows, { strength = 4, iterations = 60 } = {}) {
  const n = model.prior.length;
  const L = rows.map((r) => model.prior.map((_, i) => questions.reduce((s, q, j) => (r.answers[j] == null ? s : s + Math.log(model.like(q, i, key(r.answers[j])))), 0)));
  let pi = [...model.prior], R = [];
  for (let it = 0; it < iterations; it++) {
    R = L.map((l) => { const m = Math.max(...l); return normalise(l.map((x, i) => Math.exp(x - m) * pi[i])); });
    pi = pi.map((_, i) => (R.reduce((s, r) => s + r[i], 0) + strength * model.prior[i]) / (rows.length + strength));
  }
  return { weights: pi, students: rows.map((r, s) => {
    let b = 0; for (let i = 1; i < n; i++) if (R[s][i] > R[s][b]) b = i;
    const other = b === model.hyps.length, h = model.hyps[b] || null;
    const bugs = other ? [] : h.map((ri, ci) => ({ component: model.topic.components[ci], rule: model.topic.components[ci].rules[ri] })).filter((x) => !x.rule.ok);
    return { name: r.name, answers: r.answers, p: R[s][b], other, h, bugs };
  }) };
}

export function normalise(w) { const s = w.reduce((a, b) => a + b, 0); return w.map((x) => x / s); }
export function shuffle(a, rng = Math.random) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
