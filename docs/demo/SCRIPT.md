# 60-second demo video

`scripts/record_demo.mjs` records the walkthrough below from the built app, so anyone can
reproduce it. It uses the offline buyer and the scripted strong rep from `eval/scripts.js`
(no API key, no microphone), and writes WebVTT captions timed from the real run.

```bash
npm run build
npm i --no-save playwright && npx playwright install chromium   # recording only, not a dependency
npm run demo:record          # -> demo-out/pitchperfect-demo.webm + pitchperfect-demo.vtt
# optional: burn the captions in for LinkedIn / YouTube Shorts
ffmpeg -i demo-out/pitchperfect-demo.webm -vf subtitles=demo-out/pitchperfect-demo.vtt \
  -c:v libx264 -pix_fmt yuv420p -movflags +faststart demo-out/pitchperfect-demo-captioned.mp4
```

`demo-out/` is git-ignored: video files stay out of the repository.

## Shot list and voice-over

Times are approximate (the script runs in about 55 seconds). The on-screen captions are
the short lines; the voice-over is optional if you want to narrate over the recording.

| Time | On screen | Caption | Voice-over |
|---|---|---|---|
| 0:00 | Home page | PitchPerfect: practice sales calls with an AI buyer, then get scored. | "Sales reps get one shot at a discovery call. PitchPerfect lets you practice it first." |
| 0:04 | Buyer cards | Pick a buyer. Each one has hidden problems and real objections. | "Each buyer has problems they won't volunteer and objections they will." |
| 0:07 | Call with Marcus Reed (CFO) | Calling Marcus, a CFO. Talk or type, like a real discovery call. | "I'll call Marcus, a skeptical CFO at a trucking company." |
| 0:09 | Rep's turns 1-3 | Open with a question / dig in / ask how he measures it | "Good reps lead with questions. Live stats track talk share and what's been uncovered." |
| 0:19 | Rep's turns 4-7 | Tie value to his numbers / ROI with proof / price as payback / change management | "Then tie the value to his own numbers and handle each objection." |
| 0:33 | Close | Ask for a specific next step. | "And ask for a specific next step." |
| 0:36 | Scorecard | Hang up to get a rubric scorecard. | "Hang up, and you get a five-part rubric score." |
| 0:40 | Analytics + transcript | Each score comes with evidence, call analytics and the full transcript. | "Every score explains why, with talk-time analytics and the transcript." |
| 0:47 | Back to top | Free, runs in your browser. Bring your own LLM key for a live AI buyer. | "It's free, runs in your browser, and works with any LLM key you bring." |

## Where to post

- README (link the video file from a GitHub release or upload it to an issue comment to get a hosted URL).
- Portfolio project page and LinkedIn post (captioned MP4, 1280x900).
