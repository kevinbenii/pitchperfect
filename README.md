# PitchPerfect 🎙️

[![CI](https://github.com/kevinbenii/pitchperfect/actions/workflows/ci.yml/badge.svg)](https://github.com/kevinbenii/pitchperfect/actions/workflows/ci.yml) [![Deploy](https://github.com/kevinbenii/pitchperfect/actions/workflows/pages.yml/badge.svg)](https://github.com/kevinbenii/pitchperfect/actions/workflows/pages.yml) [![License](https://img.shields.io/badge/license-see%20LICENSE-lightgrey)](LICENSE)

**A voice AI sales coach.** Pick a buyer persona, hold the mic button and run the call out loud. The AI buyer answers with its voice, keeps its problems hidden until you ask good questions, and pushes back when you pitch too early. When you hang up you get a weighted rubric score, talk analytics and the three things to fix next.

> **Live demo: https://kevinbenii.github.io/pitchperfect/** (try [a sample scorecard](https://kevinbenii.github.io/pitchperfect/?demo=cfo)) · Stack: JavaScript, React, Vite, Web Speech API, OpenAI-compatible + Anthropic LLM APIs, Vitest, GitHub Actions
>
> Costs nothing to run: the offline mode needs no API key, and the LLM mode works with free tiers (Groq, Gemini) or a local model (Ollama).

![scorecard](docs/screenshot.png)

**Contents:** [Features](#features) · [Results (v0.1)](#results-v01) · [How it works](#how-it-works) · [Run it](#run-it) · [Project layout](#project-layout) · [Limitations](#limitations) · [Roadmap](#roadmap) · [Background](#background) · [License, privacy and security](#license-privacy-and-security)

## Features

- **Three buyer personas** (CFO, IT director, cafe owner) with hidden pains, real objections and a rule for when they agree to a next step
- **Persona builder**: build your own buyer for the call you have coming up (company, product, hidden problems, objections); saved in your browser and played by both the offline and LLM buyers
- **Share buyers**: export a custom buyer as a small .json file and import it in another browser or on a teammate's machine (validated and length-capped on import)
- **Draft a buyer from a description**: describe the buyer in a sentence or two and your own AI provider fills in the builder form for you to review (model output is parsed strictly and length-capped; nothing is saved until you press Save)
- **Push-to-talk voice calls**: speech-to-text in, spoken buyer replies out; typing always works too
- **Offline mode with no API key**, or bring your own key for Groq, Gemini, OpenRouter, Ollama, OpenAI or Anthropic
- **Live tips**: one short suggestion during the call for your next turn (answer the concern, ask an open question, ask for a next step); turn it off in Settings, and it stays off while you score calls yourself first
- **Weighted rubric scorecard** (discovery, listening, value, objections, close) with the evidence behind every score and the three things to fix next; from your second call with a buyer it also shows what changed since the last one, skill by skill; print it or save it as a PDF (just the scorecard, analytics and transcript) to share with a manager or coach, or copy a short text summary (scores and tips, no transcript) to paste into a message
- **Question review**: every question you asked on the call, marked open or closed, with a way to reopen each closed one
- **Listening review**: how many of your replies built on what the buyer had just said, with the ones that changed the subject or ran past 60 words
- **Value review**: the statements where you made your case, showing which used the buyer's own words, which gave a number or proof, and how to strengthen the rest
- **Objection review**: each objection or concern the buyer raised next to your answer, showing whether you acknowledged it, asked a question back and gave proof
- **Next-step review**: every time you asked for a next step, the buyer's answer, and whether you named a day or time and got a clear yes
- **Filler-word review**: which filler words you lean on, how often, and the replies that held the most of them
- **Talk analytics**: talk share, questions asked, filler words, pace, longest monologue
- **Progress tracking:** average, best score, trend and your weakest rubric skill across saved calls, with a score sparkline and a three-step drill for that skill (one click starts a call with the buyer who tests it hardest); a per-skill table comparing your first and latest calls; a per-buyer table (calls, average, best, latest, next-step rate); a weekly practice goal with streak; download your call history as a CSV (overall + each rubric skill per call)
- **Call history and a hand-scoring tool** for building a real validation set, with a blind mode (Settings) that hides the coach's scores until you have rated the call yourself, then shows both side by side; delete one call or all of them (with their hand scores) from this browser at any time
- **Backup and restore**: save your calls, hand scores, custom buyers and weekly goal as one file and add them to another browser. Restoring never replaces what is already there, and the file never contains your settings or API key
- **Measured evaluation**: scripted strong vs weak reps and scorer-vs-label agreement, rebuilt with one command

## Results (v0.1)

**Does the coach tell good calls from bad ones?** Scripted reps played against the offline buyer (`npm run simulate`):

| Persona | Strong rep | Weak rep |
|---|---|---|
| Marcus Reed, CFO (hard) | **86**/100, next step booked | 28/100, no next step |
| Priya Shah, IT director (medium) | **93**/100, next step booked | 27/100, no next step |
| Tony Alvarez, cafe owner (easy) | **86**/100, next step booked | 29/100, no next step |

Strong reps averaged **88 vs 28** and booked the next step in 3 of 3 calls; weak reps booked 0 of 3.

**Does the scorer agree with labels?** 30 labeled synthetic calls (`npm run eval`). Each call is built from intended behavior levels 1-5 per dimension, following the rubric anchors, with varied phrasing:

| Dimension (weight) | Spearman | Quadratic-weighted kappa | MAE (1-5 scale) | Always-3 baseline MAE | Within ±1 |
|---|---|---|---|---|---|
| Discovery (25%) | 0.90 | 0.88 | **0.40** | 1.20 | 93% |
| Listening & talk ratio (15%) | 0.92 | 0.76 | **0.83** | 1.20 | 90% |
| Value articulation (20%) | 0.39 | 0.40 | 1.03 | 1.07 | 73% |
| Objection handling (25%) | 0.92 | 0.90 | **0.40** | 1.20 | 100% |
| Next step / close (15%) | 0.78 | 0.78 | **0.73** | 1.20 | 93% |
| **Overall 0-100 score** | Pearson **0.85** | | 10.6 points | | |

Scoring takes about 0.6 ms per call offline. 25 Vitest tests run in CI, including mocked-fetch tests of every provider and of the browser LLM path.

**Honest read of the numbers.**
- These labels are synthetic, and I wrote both the generator and the scorer, so this is a sanity check, not validation. The real test is 30 real practice calls scored blind by a person ([eval/HAND_SCORING.md](eval/HAND_SCORING.md)). That's the next milestone, and the app has a built-in hand-scoring tool for it.
- **Value articulation is the weak spot (0.39).** Keyword overlap can't tell whether a benefit is tied to *this* buyer's problem ("that would help with that"). That's exactly what the LLM judge is for, and the hand-scored set will show whether it actually does better.
- Listening ranks calls well (0.92) but is often one level off (27% exact). Its talk-ratio thresholds still need calibrating on real calls.

## How it works

```
mic ──► push-to-talk speech-to-text (browser Web Speech API, or Whisper via Groq/OpenAI)
            │
            ▼
   rep turn ──► buyer engine ──────────────────────────────► buyer reply ──► speech synthesis
                 ├─ offline: rule-based state machine (pains revealed by discovery,
                 │   objections raised on pitch, patience meter, next-step rule)
                 └─ LLM: persona system prompt → any provider (one chat() interface)
            │
   hang up ─► analytics (talk share, questions, fillers, pace, longest turn)
            ─► rubric score: LLM judge (JSON, strict parse) ── falls back to ──► heuristic scorer
            ─► scorecard, coaching tips, history, hand-scoring → eval harness
```

**Buyer personas** (`src/core/personas.js`) are full scenarios: who the buyer is, the product the rep is selling (with facts to use), three hidden pains with the topics that unlock them, two or three objections with what it takes to resolve them, and the rule for agreeing to a next step. The offline engine and the LLM prompt use the same data, so both modes play the same character.

**Rubric** (`src/core/rubric.js`): Discovery 25%, Listening 15%, Value 20%, Objection handling 25%, Next step 15%, each 1-5 with written anchors. The heuristic scorer is transparent: every score comes with the evidence it used (for example, "3 objections; average reply quality 3.7/5 (acknowledge, clarify, evidence)").

**Swappable LLM providers** (`src/core/providers.js`): Groq, Google Gemini, OpenRouter, Ollama, OpenAI and Anthropic, through one `chat(config, messages)` function. Model and base URL can be overridden, so any OpenAI-compatible endpoint works. Keys are stored only in the user's browser.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173  (Chrome or Edge for browser speech recognition)
npm test             # Vitest
npm run simulate     # strong vs weak scripted reps → reports/simulations.json
npm run demo:record  # 60-second captioned walkthrough video (see docs/demo/SCRIPT.md)
npm run eval         # scorer agreement on labeled calls → reports/eval.json
# LLM judge on the same calls (free Groq key from console.groq.com):
PP_PROVIDER=groq PP_API_KEY=... npm run eval
```

Deep links: `?call=cfo|it|owner` opens a call, `?demo=cfo|it|owner` opens a sample scorecard.

## Project layout

```
src/core/      personas, offline buyer, providers, prompts, analytics, rubric, LLM judge, session
src/ui/        React app: home, call screen (push-to-talk), scorecard, settings, speech hooks
eval/          scripted reps, synthetic call generator, eval runner + stats, hand-scoring protocol
tests/         Vitest suite
reports/       simulations.json, eval.json (generated)
docs/          plan, screenshots, demo video script (docs/demo/)
scripts/       dist security check, demo video recorder
```

## Limitations
- Browser speech recognition works in Chrome and Edge, not Firefox. Typing always works, and Whisper mode works anywhere with a key.
- Calling an LLM provider directly from the browser exposes the user's own key to their own browser only. A shared public key would need a small server relay (planned).
- The offline buyer is a rule-based state machine. It's good for practicing structure, not for natural conversation.
- Product facts and reference customers in the personas are fictional.

## Roadmap
See [docs/PLAN.md](docs/PLAN.md): real hand-scored validation set (30 calls), LLM judge agreement on it, server relay for a shared free-tier key. Done since v0.1: persona builder with "Draft with AI", progress tracking, call-history CSV, demo video recorder.

## Background
This builds on my work on GAMA, a voice AI role-play system with LLM personas and a weighted rubric. PitchPerfect is a fresh codebase that adds an offline mode, swappable providers and a measured evaluation of the scorer.

## License, privacy and security
Code © Kevin Beni, all rights reserved (see [LICENSE](LICENSE)); it is public so reviewers can read it. What happens to your voice, transcript and API key:
[LEGAL.md](LEGAL.md). How to report a security problem: [SECURITY.md](SECURITY.md).
