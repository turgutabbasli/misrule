import { topics, Model, key, show, parseAnswer, diagnoseClass } from './engine.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (p) => (p > 0 && p < 0.005 ? '<1%' : p > 0.995 && p < 1 ? '>99%' : `${Math.round(p * 100)}%`);
const frac = (n, d) => `<span class="frac"><span>${n}</span><span>${d}</span></span>`;
const drawQ = (q) => (q.op && q.b ? `${frac(q.a, q.b)}<span>${q.op === '-' ? '−' : q.op}</span>${frac(q.c, q.d)}<span>=</span>` : `<span class="col"><span>${q.x}</span><span>−&nbsp;${q.y}</span></span>`);
const textQ = (q) => topics[q.b ? 'fractions' : 'subtraction'].text(q).replace(' - ', ' − ');
const value = (a) => (typeof a === 'number' ? a : a.n / a.d);

// ---------- practice ----------
let topic, model, cur, sealed, score, phase, check, timer, last;

function start(id = topic?.id || 'fractions') {
  clearTimeout(timer);
  if (topic?.id !== id) {
    topic = topics[id]; model = new Model(topic);
    $('#pretend').innerHTML = topic.components.flatMap((c, ci) => c.rules.map((r, ri) => (r.ok ? '' : `<option value="${ci}.${ri}">${esc(r.name[0].toLowerCase() + r.name.slice(1))}</option>`))).join('');
    document.querySelectorAll('[data-topic]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.topic === id));
  }
  model.reset(); score = { hit: 0, of: 0, wrong: 0 }; last = null; phase = 'ask'; ask();
}

function ask() {
  const { q, gain } = proving() ? { q: proofQuestion(), gain: 0 } : model.next(); cur = q;
  const f = model.forecast(q);
  // Commit to a prediction before the answer is typed, once there is something to go on.
  sealed = model.history.length >= 2 && f[0].p >= 0.55 && !model.top().other ? { ...f[0], text: display(q, f[0].k) } : null;
  const ways = f.filter((x) => x.p > 0.02).length;
  $('#why').textContent = proving() ? 'It has a theory. Now it has to prove it by predicting your answers.' : model.history.length === 0 ? `Starting with ${model.hyps.length} different ways a student might be working.` : `Chose this question because it best separates the ideas still standing: ${ways === 1 ? 'one likely answer' : `${ways} likely answers`}, ${gain.toFixed(1)} bits expected.`;
  draw(); beliefs();
}

// Once sure of a wrong rule, the model must predict two wrong answers before it may name the rule.
const PROOFS = 2;
const proving = () => model.done() && model.history.length < 10 && model.diagnosis().bugs.length > 0 && score.wrong < PROOFS;
function proofQuestion() {
  const { h } = model.top(), asked = new Set(model.history.map((x) => textQ(x.q)));
  const tried = (q) => (q.op ? model.history.filter((x) => x.q.op === q.op).length : 0);
  return model.pool.filter((q) => !asked.has(textQ(q)) && key(topic.answer(q, h)) !== key(topic.correct(q)))
    .map((q) => ({ q, v: model.forecast(q)[0].p - 0.02 * tried(q) - 0.001 * (q.b ? q.b + q.d : q.x / 50) })).sort((a, b) => b.v - a.v)[0].q;
}

// Show a predicted answer the way that student would write it, unsimplified.
function display(q, k) {
  let best = null, w = -1;
  model.hyps.forEach((h, i) => { const a = topic.answer(q, h); if (key(a) === k && model.w[i] > w) { w = model.w[i]; best = a; } });
  return best === null ? k : show(best);
}

function submit(ans) {
  const right = key(ans) === key(topic.correct(cur));
  let slip = null;
  if (sealed) { const hit = sealed.k === key(ans); score.of++; if (hit) score.hit++; if (!sealed.right) score.wrong++; slip = { hit, text: sealed.text }; }
  model.observe(cur, ans);
  Object.assign(model.history.at(-1), { right, slip }); last = model.history.at(-1);
  if (model.done() && !proving()) { phase = 'found'; cur = null; $('#why').textContent = `Sure enough to stop after ${model.history.length} questions.`; beliefs(); draw(); } else ask();
}

const past = () => (model.history.length ? `<ul class="past">${[...model.history].reverse().map((h) => `<li><span class="sum">${textQ(h.q)}</span><span class="hand">${show(h.ans)}</span><span class="tag ${h.right ? '' : 'no'}">${h.right ? 'right' : 'wrong'}${h.slip ? (h.slip.hit ? ', predicted' : `, predicted ${h.slip.text}`) : ''}</span></li>`).join('')}</ul>` : '');

const slipHTML = () => {
  const open = last?.slip ? `<div class="slip open"><p>${last.slip.hit ? 'Opened: the prediction was right.' : 'Opened: the prediction was wrong.'} ${textQ(last.q)} = <b>${last.slip.text}</b></p><p class="note">${score.hit} of ${score.of} predicted before you answered</p></div>` : '';
  return open + (sealed && phase === 'ask' ? `<div class="slip"><p>Your next answer is already written down here. Answer, and it opens.</p></div>` : '');
};

const form = (label) => `<form class="ansrow" id="f"><label class="note" for="a">${label}</label><input id="a" autocomplete="off" inputmode="text" placeholder="${topic.id === 'fractions' ? 'e.g. 3/4' : ''}"><button class="btn">Check</button></form><p class="err" id="e" role="alert"></p>`;
function wire(on) {
  $('#f').addEventListener('submit', (e) => { e.preventDefault(); const a = parseAnswer(topic.id, $('#a').value); if (!a) { $('#e').textContent = topic.id === 'fractions' ? 'Type a fraction like 3/4, or a whole number.' : 'Type a whole number.'; return; } on(a); });
  if (matchMedia('(min-width:861px)').matches && !auto) $('#a').focus({ preventScroll: true });
}

function draw() {
  if (phase === 'ask') {
    $('#sheet').innerHTML = `<p class="note">Question ${model.history.length + 1}. Answer the way you normally would.</p><div class="q">${drawQ(cur)}</div>${form('Your answer')}${slipHTML()}${past()}`;
    wire(submit);
  } else if (phase === 'found') {
    const d = model.diagnosis(); let html = '';
    if (d.other) html = `<div class="find"><h2>This is not a mistake Misrule knows.</h2><p>The wrong answers do not fit any rule in its library, so it will not guess. Ask the student to talk through one of these out loud.</p></div>`;
    else if (!d.bugs.length) html = `<div class="find"><h2>No wrong rule here.</h2><p>${model.history.every((h) => h.right) ? 'Every answer was right, on questions picked to catch each wrong rule.' : 'The odd wrong answer looks like a slip, not a habit.'}</p></div>`;
    else html = (d.p < 0.9 ? `<p class="note">Best explanation so far, ${pct(d.p)} sure.</p>` : '') + d.bugs.map((b) => finding(b, d.h)).join('');
    $('#sheet').innerHTML = html + (d.bugs.length ? `<button class="btn" id="again">Try three where the old rule fails</button>` : '') + slipHTML() + past();
    if (d.bugs.length) $('#again').onclick = () => startCheck(d);
  } else drawCheck();
}

function finding({ component: c, rule: r }, h) {
  const ci = topic.components.indexOf(c), without = h.map((x, i) => (i === ci ? 0 : x));
  // Use one of the student's own answers that this rule, and not another, explains.
  const own = model.history.find((x) => !x.right && key(x.ans) === key(topic.answer(x.q, h)) && key(topic.answer(x.q, without)) !== key(x.ans));
  return `<div class="find"><p class="where">${c.name}</p><h2>${esc(r.name)}</h2>${own ? `<p>That is how ${textQ(own.q)} became <span class="hand">${show(own.ans)}</span>:</p><ul class="steps">${r.steps(own.q).map((s) => `<li>${esc(s.replace(/ - /g, ' − '))}</li>`).join('')}</ul>` : ''}<h3>Why it cannot be right</h3><p>${esc(r.breaks)}</p>${picture(c, r, ci)}<h3>What to do instead</h3><p>${esc(r.fix)}</p></div>`;
}

function picture(c, r, ci) {
  const h = topic.components.map((_, i) => (i === ci ? c.rules.indexOf(r) : 0));
  const q = r.pic || { op: '-', ...{ borrow: { x: 21, y: 19 }, zero: { x: 20, y: 3 }, across: { x: 205, y: 8 } }[c.id] };
  const says = topic.answer(q, h), really = topic.correct(q);
  const rows = r.pic ? [[`${q.a}/${q.b}`, q.a / q.b, ''], [`${q.op === '-' ? '−' : q.op} ${q.c}/${q.d}`, q.c / q.d, '']] : [[`start with ${q.x}`, q.x, ''], [`take away ${q.y}`, q.y, '']];
  rows.push([`rule says ${show(says)}`, value(says), 'bad'], [`really ${key(really).replace('/1', '')}`, value(really), 'good']);
  const max = Math.max(...rows.map((x) => x[1]));
  return `<div class="pics" aria-hidden="true">${rows.map(([l, v, k]) => `<div class="${k}"><span>${l}</span><span class="t"><i style="width:${(v / max) * 100}%"></i></span></div>`).join('')}</div>`;
}

function startCheck(d) {
  const bad = model.pool.filter((q) => key(topic.answer(q, d.h)) !== key(topic.correct(q)) && !model.history.some((x) => textQ(x.q) === textQ(q)));
  // Cover each wrong rule in turn, easy numbers first.
  const size = (q) => (q.b ? q.b * q.d + q.a + q.c : q.x);
  const lists = d.bugs.map((b) => { const ci = topic.components.indexOf(b.component); return bad.filter((q) => key(topic.answer(q, topic.components.map((_, i) => (i === ci ? d.h[i] : 0)))) !== key(topic.correct(q))).sort((a, b) => size(a) - size(b)); });
  const qs = []; for (let i = 0; qs.length < 3 && i < 30; i++) { const q = lists[i % lists.length].shift(); if (q && !qs.includes(q)) qs.push(q); }
  check = { qs, i: 0, res: [], h: d.h }; phase = 'check'; last = null; draw();
}
function drawCheck() {
  const { qs, i, res, h } = check;
  const list = res.length ? `<ul class="past">${res.map((x) => `<li><span class="sum">${textQ(x.q)}</span><span class="hand">${show(x.a)}</span><span class="tag ${x.ok ? '' : 'no'}">${x.ok ? 'right' : x.old ? 'the old rule again' : `wrong, it is ${key(topic.correct(x.q)).replace(/\/1$/, '')}`}</span></li>`).join('')}</ul>` : '';
  if (i >= qs.length) {
    const ok = res.filter((x) => x.ok).length, old = res.filter((x) => x.old).length;
    $('#sheet').innerHTML = `<div class="find"><h2>${ok} of ${qs.length} right.</h2><p>${ok === qs.length ? `The old rule would have got 0 of ${qs.length}. Come back in a few days and check it stayed that way.` : old ? 'The old rule is still showing up. Go back to the picture and say out loud why it breaks.' : 'The old rule is gone. What is left looks like slips.'}</p></div><button class="btn quiet" id="back">Back to the explanation</button>${list}`;
    $('#back').onclick = () => { phase = 'found'; draw(); }; return;
  }
  $('#sheet').innerHTML = `<p class="note">Check ${i + 1} of ${qs.length}. The old rule gets this one wrong.</p><div class="q">${drawQ(qs[i])}</div>${form('Your answer')}${list}`;
  wire((a) => { const q = qs[i]; res.push({ q, a, ok: key(a) === key(topic.correct(q)), old: key(a) === key(topic.answer(q, h)) }); check.i++; draw(); });
}

function beliefs() {
  const box = $('#beliefs'), B = model.beliefs();
  if (box.dataset.t !== topic.id) {
    box.dataset.t = topic.id;
    const row = (cls, id, name) => `<div class="belief ${cls}" id="b-${id}"><span>${esc(name)}</span><span></span><span class="bar"><i></i></span></div>`;
    box.innerHTML = B.map((b) => `<div class="comp"><h3>${b.component.name}</h3>${b.rules.map((x) => row(x.rule.ok ? 'ok' : '', `${b.component.id}-${x.rule.id}`, x.rule.name)).join('')}</div>`).join('') + `<div class="comp"><h3>None of these</h3>${row('unk', 'other', 'A mistake it does not know')}</div>`;
  }
  const set = (id, p) => { const el = $(`#b-${id}`); el.children[1].textContent = pct(p); el.querySelector('i').style.width = `${p * 100}%`; el.classList.toggle('hot', p > 0.5); };
  B.forEach((b) => b.rules.forEach((x) => set(`${b.component.id}-${x.rule.id}`, x.p))); set('other', model.other);
}

// Pretend student: types the answers that one wrong rule produces.
let auto = false;
function play() {
  const [ci, ri] = $('#pretend').value.split('.').map(Number), h = topic.components.map((_, i) => (i === ci ? ri : 0));
  start(); auto = true;
  const step = () => {
    if (phase !== 'ask') { auto = false; return; }
    const text = show(topic.answer(cur, h)), box = $('#a'); let i = 0;
    const type = () => { if (!box.isConnected) return; if (i < text.length) { box.value += text[i++]; timer = setTimeout(type, 170); } else timer = setTimeout(() => { submit(topic.answer(cur, h)); timer = setTimeout(step, 1700); }, 650); };
    timer = setTimeout(type, 900);
  };
  step();
}

document.querySelectorAll('[data-topic]').forEach((b) => (b.onclick = () => { auto = false; start(b.dataset.topic); }));
$('#restart').onclick = () => { auto = false; start(); };
$('#play').onclick = play;

// ---------- class ----------
const SAMPLE = `Student, 1/2 + 1/3, 2/5 + 1/4, 5/6 - 1/2, 3/4 + 1/8, 1/2 × 3/4, 2/3 × 2/3, 3/4 ÷ 1/2, 2/5 ÷ 3/4
Aysel, 2/5, 3/9, 4/4, 4/12, 3/8, 4/9, 6/4, 8/15
Ben, 5/6, 13/20, 2/6, 7/8, 3/8, 4/9, 3/2, 8/15
Chidi, 2/5, 3/9, 4/4, 4/12, 3/8, 4/9, 3/2, 8/15
Dana, 5/6, 13/20, 1/3, 7/8, 3/8, 4/3, 3/2, 8/15
Emin, 2/5, 3/9, 4/4, 4/12, 3/8, 4/9, 3/8, 6/20
Farah, 5/6, 13/20, 1/3, 7/8, 3/8, 4/9, 4/6, 15/8
Goran, 5/6, 13/20, 1/3, 7/8, 3/8, 4/9, 4/6, 15/8
Hana, 2/5, 3/9, 4/4, 4/12, 3/8, 4/9, 3/2, 7/15
Ivan, 5/6, 13/20, 1/3, 7/8, 6/8, 4/3, 3/2, 8/15
Jun, 5/6, 12/20, 1/3, 7/8, 3/8, 4/9, 3/2, 8/15
Kamran, 2/5, 3/9, 4/4, 4/12, 3/8, 4/9, 4/6, 15/8
Lina, 1/7, 9/2, 5/5, 1/1, 8/3, 2/9, 7/1, 1/9`;

function parseQ(s) {
  const t = s.trim().replace(/−|–/g, '-').replace(/[x*]/gi, '×').replace(/:/g, '÷');
  let m = t.match(/^(\d+)\/(\d+)\s*([+\-×÷])\s*(\d+)\/(\d+)$/); if (m) return { a: +m[1], b: +m[2], op: m[3], c: +m[4], d: +m[5] };
  m = t.match(/^(\d+)\s*-\s*(\d+)$/); return m ? { op: '-', x: +m[1], y: +m[2] } : null;
}

function analyse() {
  const msg = $('#csvmsg'), out = $('#classout'), lines = $('#csv').value.split('\n').map((l) => l.split(/,|\t|;/).map((x) => x.trim())).filter((l) => l.some(Boolean));
  out.innerHTML = ''; msg.textContent = '';
  if (lines.length < 2) { msg.textContent = 'Add the questions on the first line and at least one student below.'; return; }
  const qs = lines[0].slice(1).filter(Boolean).map(parseQ), bad = qs.findIndex((q) => !q);
  if (!qs.length || bad >= 0) { msg.textContent = `Question ${bad + 1} is not readable. Write it like 1/2 + 1/3 or 503 - 47.`; return; }
  const T = topics[qs[0].b ? 'fractions' : 'subtraction'];
  if (qs.some((q) => Boolean(q.b) !== Boolean(qs[0].b))) { msg.textContent = 'Use one topic per worksheet: all fractions or all subtraction.'; return; }
  if (qs.some((q) => (q.b ? q.b * q.d * q.a * q.c === 0 : q.x <= q.y))) { msg.textContent = 'Fractions cannot contain a zero, and subtractions need the bigger number first.'; return; }
  const rows = lines.slice(1).map((l) => ({ name: l[0] || 'No name', answers: qs.map((_, i) => parseAnswer(T.id, l[i + 1] ?? '')) }));
  const r = diagnoseClass(new Model(T), qs, rows);
  const groups = new Map(); let wrong = 0, explained = 0;
  const cell = (s, i) => { const a = s.answers[i]; if (!a) return ['', '–']; const ok = key(a) === key(T.correct(qs[i])); if (ok) return ['', show(a)]; wrong++; const by = !s.other && key(T.answer(qs[i], s.h)) === key(a); if (by) explained++; return [by ? 'x' : 's', show(a)]; };
  const body = r.students.map((s) => {
    for (const b of s.bugs) { const id = `${b.component.id}.${b.rule.id}`; if (!groups.has(id)) groups.set(id, { ...b, names: [] }); groups.get(id).names.push(s.name); }
    const what = s.other ? 'Does not fit a known rule' : s.bugs.length ? s.bugs.map((b) => b.rule.name).join('; ') : 'No wrong rule';
    return `<tr><td>${esc(s.name)}</td>${qs.map((_, i) => { const [c, t] = cell(s, i); return `<td class="${c}">${t}</td>`; }).join('')}<td>${esc(what)}</td><td>${pct(s.p)}</td></tr>`;
  }).join('');
  const G = [...groups.values()].sort((a, b) => b.names.length - a.names.length), fine = r.students.filter((s) => !s.other && !s.bugs.length), odd = r.students.filter((s) => s.other);
  out.innerHTML = `<p class="headline">${wrong ? `${explained} of ${wrong} wrong answers come from ${G.length} wrong rule${G.length === 1 ? '' : 's'}.` : 'No wrong answers on this worksheet.'}</p><div class="groups">
    ${G.map((g) => `<div class="group"><div class="n">${g.names.length}</div><h3>${esc(g.rule.name)}</h3><p>${g.names.map(esc).join(', ')}</p><p class="note">${esc(g.rule.breaks)}</p></div>`).join('')}
    ${odd.length ? `<div class="group odd"><div class="n">${odd.length}</div><h3>Talk to them</h3><p>${odd.map((s) => esc(s.name)).join(', ')}</p><p class="note">Their answers do not fit any rule Misrule knows.</p></div>` : ''}
    ${fine.length ? `<div class="group fine"><div class="n">${fine.length}</div><h3>No wrong rule</h3><p>${fine.map((s) => esc(s.name)).join(', ')}</p><p class="note">Any wrong answers look like slips.</p></div>` : ''}</div>
    <div class="scroll"><table><thead><tr><th>Student</th>${qs.map((q) => `<th>${textQ(q)}</th>`).join('')}<th>Rule in use</th><th>Sure</th></tr></thead><tbody>${body}</tbody></table></div><p class="note">Red cells are wrong answers the rule explains. Dotted ones are slips.</p>`;
}
$('#csv').value = SAMPLE; $('#analyse').onclick = analyse; $('#sample').onclick = () => { $('#csv').value = SAMPLE; analyse(); };

// ---------- evidence ----------
async function evidence() {
  const box = $('#evidence'); if (box.dataset.done) return;
  let R; try { R = await (await fetch('results.json')).json(); } catch { box.innerHTML = '<p>Could not load results.json. Serve the folder over http and reload.</p>'; return; }
  box.dataset.done = 1;
  const f = R.topics.fractions, s = R.topics.subtraction, A = f.active['0.05'], B = f.random['0.05'];
  const W = 760, H = 330, l = 48, r = 150, t = 14, b = 44, x = (i) => l + (i * (W - l - r)) / 9, y = (v) => t + (1 - v) * (H - t - b);
  const path = (a) => a.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('');
  box.innerHTML = `<div class="stats"><div><b>${pct(A.accuracyByQuestion[2])}</b><span>of students fully diagnosed after 3 fraction questions, out of ${f.distinctStudents} possible kinds of student</span></div>
    <div><b>${pct(A.nextWrongAnswer)}</b><span>of later wrong answers predicted exactly. Picking among the known wrong answers at random gets ${pct(A.nextWrongAnswerGuess)}</span></div>
    <div><b>${A.questionsUntilStop.toFixed(1)}</b><span>questions on average before it stops, against ${B.questionsUntilStop.toFixed(1)} when questions are random. The page then asks up to two more to prove its theory</span></div></div>
    <figure><figcaption><b>Three chosen questions do the work of eight random ones</b><span class="note">Share of simulated students whose exact set of rules is found. Fractions, 5% of answers are random slips.</span></figcaption>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Chosen questions reach ${pct(A.accuracyByQuestion[2])} after 3 questions, random questions reach ${pct(B.accuracyByQuestion[2])}">
    ${[0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e9f3"/><text x="${l - 8}" y="${y(v) + 5}" text-anchor="end">${v * 100}%</text>`).join('')}
    ${A.accuracyByQuestion.map((_, i) => `<text x="${x(i)}" y="${H - 22}" text-anchor="middle">${i + 1}</text>`).join('')}<text x="${(l + W - r) / 2}" y="${H - 3}" text-anchor="middle">questions answered</text>
    <line id="cross" y1="${t}" y2="${H - b}" stroke="#9fb0cc" visibility="hidden"/>
    <path d="${path(B.accuracyByQuestion)}" fill="none" stroke="#7a86a0" stroke-width="2"/><path d="${path(A.accuracyByQuestion)}" fill="none" stroke="#1f4fd8" stroke-width="2.5"/>
    <text x="${W - r + 10}" y="${y(A.accuracyByQuestion[9]) - 1}" style="fill:var(--ink);font-weight:600">Misrule chooses</text><text x="${W - r + 10}" y="${y(B.accuracyByQuestion[9]) + 18}">Random question</text>
    <rect x="${l - 20}" y="0" width="${W - l - r + 40}" height="${H - b}" fill="transparent" id="hit"/></svg><p class="note" id="tip" role="status">Point at the chart for exact values.</p></figure>
    <h2>When students slip more</h2><div class="scroll"><table><thead><tr><th>Topic</th><th>Random slips</th><th>Found after 3, chosen</th><th>Found after 3, random</th><th>Questions used</th><th>Right when it stops</th></tr></thead><tbody>
    ${[f, s].flatMap((o, k) => R.slipRates.map((z) => `<tr><td>${k ? 'Subtraction' : 'Fractions'}</td><td>${pct(z)}</td><td>${pct(o.active[z].accuracyByQuestion[2])}</td><td>${pct(o.random[z].accuracyByQuestion[2])}</td><td>${o.active[z].questionsUntilStop.toFixed(1)}</td><td>${pct(o.active[z].accuracyAtStop)}</td></tr>`)).join('')}</tbody></table></div>
    <h2>Where it fails</h2><ul class="limits"><li>These are simulated students. They follow a rule consistently, apart from slips. Real students change their minds.</li>
    <li>When we removed a rule from the library and simulated a student who uses it, Misrule said “I don't know this one” ${pct(f.unknown.flaggedAsUnknown)} of the time for fractions and ${pct(s.unknown.flaggedAsUnknown)} for subtraction. Otherwise it named a similar rule, which would be wrong.</li>
    <li>It knows ${topics.fractions.components.flatMap((c) => c.rules).filter((q) => !q.ok).length + topics.subtraction.components.flatMap((c) => c.rules).filter((q) => !q.ok).length} wrong rules in two topics. The starting probabilities are our own choice, not measured in schools.</li></ul>`;
  $('#hit').addEventListener('pointermove', (e) => { const svg = e.target.ownerSVGElement, px = ((e.clientX - svg.getBoundingClientRect().left) / svg.getBoundingClientRect().width) * W; const i = Math.max(0, Math.min(9, Math.round(((px - l) / (W - l - r)) * 9))); const c = $('#cross'); c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); c.setAttribute('visibility', 'visible'); $('#tip').textContent = `After ${i + 1} question${i ? 's' : ''}: ${pct(A.accuracyByQuestion[i])} with chosen questions, ${pct(B.accuracyByQuestion[i])} with random ones.`; });
}

// ---------- views ----------
function route() {
  const v = ['practice', 'class', 'evidence'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'practice';
  for (const n of ['practice', 'class', 'evidence']) $(`#view-${n}`).hidden = n !== v;
  document.querySelectorAll('nav a').forEach((a) => (a.hash === `#${v}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (v === 'class' && !$('#classout').innerHTML) analyse();
  if (v === 'evidence') evidence();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
start('fractions'); route();
