# Hand-scoring protocol (the real validation set)

The synthetic set in `eval/data/synthetic_calls.json` only checks that the scorers move in the
right direction. The number that matters is agreement with a human on **real practice calls**.
Target: 30 calls, scored blind, before the Feb 7 demo.

## Collect
1. Do 30 practice calls in the app (10 per persona). Mix good and deliberately weak calls so every
   score level shows up. Ask 2-3 friends (ideally someone in sales) to do some of them.
2. Use at least 10 calls with an LLM buyer (Groq or Gemini free tier) so the set isn't all offline-engine text.

## Score (blind)
1. In Settings, tick **Score my calls myself first**. After each call the app shows only the transcript and the rubric,
   and reveals its own scores once you save yours. Those labels are exported with `"blind": true`; calls you skipped
   or re-scored after the reveal are not. Home counts your progress towards 30.
2. Use the anchors in `src/core/rubric.js` (1, 3 and 5 are defined; 2 and 4 are in between).
3. For a second rater, export, have them score the same calls, and report inter-rater agreement too.
   If two humans only reach QWK ~0.6, a judge at 0.6 is human-level.
4. Click **Export all** and save the file as `eval/data/hand_scored_calls.json`.

## Measure
```bash
node eval/run_eval.js eval/data/hand_scored_calls.json                                  # heuristic
PP_PROVIDER=groq PP_API_KEY=... node eval/run_eval.js eval/data/hand_scored_calls.json  # + LLM judge
```
Results go to `reports/eval_hand_scored.json`. Put the per-dimension QWK, MAE and within-1 numbers in the
README and resume bullet. Report the always-3 baseline next to them.

## Don't
- Don't tune the heuristic or the judge prompt on the same 30 calls you report. Split 15 dev / 15 test,
  or collect 10 more calls for a final check.
