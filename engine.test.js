import test from 'node:test';
import assert from 'node:assert/strict';
import { topics, Model, key, seeded, parseAnswer, diagnoseClass } from './engine.js';

const { fractions, subtraction } = topics;
const rule = (t, c, r) => { const ci = t.components.findIndex((x) => x.id === c); return t.components.map((x, i) => (i === ci ? x.rules.findIndex((y) => y.id === r) : 0)); };
const fr = (op, a, b, c, d) => ({ op, a, b, c, d });
const sub = (x, y) => ({ op: '-', x, y });

test('the correct rules are always correct', () => {
  for (const t of Object.values(topics)) for (const q of t.pool()) assert.equal(key(t.answer(q, t.components.map(() => 0))), key(t.correct(q)), t.text(q));
});

test('every counterexample shown to a student does what the text says', () => {
  const cases = [
    [fractions, 'addsub', 'across', fr('+', 1, 2, 1, 2), '1/2'], [fractions, 'addsub', 'lcmkeep', fr('+', 1, 2, 1, 3), '1/3'],
    [fractions, 'addsub', 'bigger', fr('+', 1, 2, 1, 4), '1/2'], [fractions, 'addsub', 'mulbottom', fr('+', 1, 2, 1, 2), '1/2'],
    [fractions, 'addsub', 'crossadd', fr('+', 1, 3, 1, 3), '1/1'], [fractions, 'mul', 'keepdenom', fr('×', 1, 2, 1, 2), '1/2'],
    [fractions, 'mul', 'cross', fr('×', 1, 2, 1, 2), '1/1'], [fractions, 'mul', 'addbottom', fr('×', 1, 3, 1, 3), '1/6'],
    [fractions, 'div', 'flipfirst', fr('÷', 1, 2, 1, 4), '1/2'], [fractions, 'div', 'noflip', fr('÷', 1, 2, 1, 2), '1/4'],
    [fractions, 'div', 'flipboth', fr('÷', 1, 2, 1, 2), '4/1'], [fractions, 'div', 'keepdenom', fr('÷', 2, 4, 1, 4), '1/2'],
    [subtraction, 'borrow', 'smaller', sub(21, 19), '18'], [subtraction, 'borrow', 'nodec', sub(21, 19), '12'], [subtraction, 'borrow', 'zero', sub(21, 19), '10'],
    [subtraction, 'zero', 'n', sub(20, 3), '23'], [subtraction, 'zero', 'z', sub(20, 3), '20'],
    [subtraction, 'across', 'skip', sub(205, 8), '107'], [subtraction, 'across', 'stop9', sub(205, 8), '297'],
  ];
  const bugs = Object.values(topics).flatMap((t) => t.components.flatMap((c) => c.rules.filter((r) => !r.ok)));
  assert.equal(cases.length, bugs.length, 'one case per wrong rule');
  for (const [t, c, r, q, want] of cases) { assert.equal(key(t.answer(q, rule(t, c, r))), want, `${c}.${r}`); assert.notEqual(want, key(t.correct(q)), `${c}.${r} must be wrong here`); }
});

test('likelihoods form a probability distribution', () => {
  const m = new Model(fractions, { rng: seeded(1) });
  for (const q of m.pool.slice(0, 30)) for (let i = 0; i <= m.hyps.length; i++) {
    const { right, says } = m.predictions(q), ks = new Set(i < m.hyps.length ? [right, says[i]] : [right]);
    const other = m.like(q, i, 'something-else') * m.p.wrongSpace;
    assert.ok(Math.abs([...ks].reduce((s, k) => s + m.like(q, i, k), 0) + other - 1) < 1e-9);
  }
});

test('information gain is never negative and the posterior sums to 1', () => {
  const m = new Model(subtraction, { rng: seeded(2) });
  const h = rule(subtraction, 'borrow', 'smaller');
  for (let i = 0; i < 6; i++) { const { q, gain } = m.next(); assert.ok(gain > -1e-9); m.observe(q, subtraction.answer(q, h)); assert.ok(Math.abs(m.w.reduce((a, b) => a + b, 0) - 1) < 1e-9); }
});

test('a perfectly consistent student is diagnosed for every rule set', () => {
  for (const t of Object.values(topics)) {
    const m = new Model(t, { rng: seeded(3) });
    for (const h of m.hyps) { m.reset(); while (!m.done(14)) { const { q } = m.next(); m.observe(q, t.answer(q, h)); } assert.deepEqual(m.top().h, h, JSON.stringify(h)); }
  }
});

test('answers are parsed, junk is refused', () => {
  assert.equal(key(parseAnswer('fractions', ' 10 / 12 ')), '5/6'); assert.equal(key(parseAnswer('fractions', '2')), '2/1');
  assert.equal(parseAnswer('fractions', '1/0'), null); assert.equal(parseAnswer('fractions', 'abc'), null); assert.equal(parseAnswer('subtraction', '3/4'), null);
});

test('class view learns that a mistake is common', () => {
  const m = new Model(fractions, { rng: seeded(4) }), h = rule(fractions, 'addsub', 'across');
  const qs = [fr('+', 1, 2, 1, 3), fr('+', 2, 5, 1, 4)];
  const r = diagnoseClass(m, qs, Array.from({ length: 6 }, (_, i) => ({ name: `s${i}`, answers: qs.map((q) => fractions.answer(q, h)) })));
  assert.ok(r.students.every((s) => s.bugs.some((b) => b.rule.id === 'across')));
  const i = m.hyps.findIndex((x) => String(x) === String(h)); assert.ok(r.weights[i] > m.prior[i]);
});
