# Misrule

**It predicts your next wrong answer.**

![Misrule opening a sealed prediction that matched the student's wrong answer](screenshot.png)

Most wrong answers in maths are not random. A student who writes 1/2 + 1/3 = 2/5 is following a rule: add the tops, add the bottoms. Marking it wrong does not touch the rule.

Misrule finds the rule. It asks a few questions, works out which wrong rule explains the answers, and proves it by sealing a prediction of the student's next answer before they type it. Then it shows why the rule breaks and checks whether it is gone.

Try it: https://turgutabbasli.github.io/misrule/

Track: **AI + Education**. Built for ForgeHacks December 2026.

## Run it

No build, no API key, no account. ES modules need a local server:

```
python -m http.server 8000
```

Open http://localhost:8000. To see it work without answering anything, pick a pretend student and press **Play**.

Tests and evaluation need Node 20 or newer:

```
node --test
node evaluate.js
```

## What it does

- **Practice.** Diagnoses one student in about 4 questions, then makes up to 2 sealed predictions before it names a rule.
- **Whole class.** Paste one worksheet of answers. Students are grouped by the rule they are using, so a teacher knows what to teach again and to whom.
- **How well it works.** The evaluation results, including where it fails.

## How the AI works

There is no chatbot here. The model is a small Bayesian learner written from scratch in [`engine.js`](engine.js).

1. **Every possible student is a program.** Each skill has one correct rule and several wrong ones, written as code that produces an answer. One rule per skill gives 120 different fraction students and 16 subtraction students, after merging those no question can tell apart.
2. **Belief update.** After each answer, Bayes' rule updates the probability of every student. The model allows for slips: 92% of answers follow the rule, 4% are right anyway, 4% are something else.
3. **Choosing the question.** It asks the question with the highest expected information gain, in bits.
4. **Saying "I don't know".** One extra hypothesis stands for a mistake outside the library. If it wins, Misrule names no rule.
5. **Learning from a class.** In the class view, expectation-maximisation learns how common each wrong rule is in that class and uses it when diagnosing each student.

The idea that arithmetic mistakes follow buggy procedures comes from Brown and Burton's BUGGY (1978), and from Brown and VanLehn's repair theory (1980).

## Results

400 simulated students per setting, fractions, 5% random slips:

| | Misrule chooses | Random questions |
|---|---|---|
| Exact set of rules found after 3 questions | 93% | 55% |
| Questions before it is sure | 4.0 | 6.4 |
| Correct when it stops | 99.8% | 95.8% |

From the fourth question on, it predicts 80% of wrong answers exactly. Guessing among the known wrong answers gets 25%.

`node evaluate.js` reproduces every number and writes `results.json`.

## Limits

- **Not tested with real students.** All results come from simulated ones, who follow their rule consistently apart from slips.
- When a student uses a wrong rule that is missing from the library, Misrule says so 68% of the time for fractions and 76% for subtraction. Otherwise it names a similar rule, which is wrong. For one rule (finding the common denominator but not changing the tops) it never noticed the gap.
- It knows 19 wrong rules in two topics. The starting probabilities are chosen by us, not measured in schools.

## Files

| File | What it is |
|---|---|
| `engine.js` | Rules, Bayesian model, question choice, class learning |
| `app.js`, `index.html`, `style.css` | The page |
| `engine.test.js` | 7 tests, including every counterexample shown to students |
| `evaluate.js`, `results.json` | Simulation study and its output |

## Credits

Code, text and evaluation were written with Claude (Anthropic) as an AI coding tool during the event. The class in the demo is made up. Fonts: Atkinson Hyperlegible Next and Kalam, from Google Fonts. The demo video uses an ElevenLabs voice and the track "Evolution" by Aylex (freetouse.com).
