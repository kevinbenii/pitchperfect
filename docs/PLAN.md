# PitchPerfect plan

**Goal:** an open-source voice AI sales coach that a recruiter can try in 2 minutes, with an evaluated
scoring model behind it. Live demo by **Feb 7, 2027** (recruiting checkpoint).

## v0.1 (done, Dec 2026)
- 3 buyer personas (easy / medium / hard), each with hidden pains, objections and a next-step rule
- Offline buyer engine (free, deterministic), swappable LLM buyer: Groq, Gemini, OpenRouter, Ollama, OpenAI, Anthropic
- Push-to-talk speech-to-text (browser Web Speech API, or Whisper through the provider), spoken buyer replies
- Weighted 5-dimension rubric: heuristic scorer + LLM judge with JSON parsing and fallback
- Talk analytics: talk share, open/closed questions, fillers, longest turn, words per minute
- Scorecard, call history, transcript export, built-in hand-scoring tool
- Eval harness: scripted strong/weak reps, 30 labeled synthetic calls, Spearman / QWK / MAE vs an always-3 baseline
- Vitest suite, GitHub Actions CI, GitHub Pages deploy

## Milestones to Feb 7
| Week of | Milestone |
|---|---|
| Jan 11 | (Repo + Pages live since Dec 9.) Try all three personas on Groq + Gemini free tiers; fix prompt issues |
| Jan 18 | Collect 30 real practice calls (some by friends), hand-score blind (eval/HAND_SCORING.md) |
| Jan 25 | Run heuristic + LLM judge on the hand-scored set; tune on a dev half, report on the test half |
| Feb 1 | Persona builder (paste a product + buyer description), progress chart across calls, 60-second demo video |
| Feb 7 | README metrics final, LinkedIn post, resume bullet updated with the real judge agreement |

## Later
- Server-side relay (Cloudflare Worker) so the demo can use a shared free-tier key with rate limiting
- Streaming replies and lower-latency voice (Groq Whisper + streaming TTS)
- Team mode: a manager assigns scenarios and sees reps' trends
