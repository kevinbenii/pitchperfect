# Privacy, terms and third-party licenses

## Privacy (what happens to your voice, text and key)
PitchPerfect has no server, no accounts, no cookies and no analytics. The author receives nothing.
- **Call history and hand scores** stay in your browser's local storage. Clear them by clearing site data.
  A backup file, if you save one, contains your transcripts and scores (not your API key) and stays wherever you put it.
- **Your API key** is kept in this browser tab only (sessionStorage) unless you tick "Remember the key",
  which stores it in this browser's local storage. It is sent only to the provider you picked.
  The site's Content-Security-Policy blocks requests to any other host.
- **Speech-to-text.** In "Browser" mode your browser's built-in recognizer is used. In Chrome and
  Edge that sends your audio to Google or Microsoft for recognition under their privacy terms.
  In "Whisper" mode the audio goes to the provider you picked. "Typing only" sends no audio anywhere.
- **LLM providers.** In any mode other than Offline, your transcript goes to the provider you picked
  (Groq, Google Gemini, OpenRouter, OpenAI, Anthropic, or a local Ollama). Their terms and privacy
  policies apply. Some free tiers (for example Gemini's unpaid tier) may use your content to improve
  their models. Do not practise with real customer names, prices or other confidential information.
- Only practise with your own voice. Do not record or upload other people's calls without their consent.

## Disclaimer
PitchPerfect is a practice tool and an educational portfolio project. Scores and coaching come from
heuristics and AI models and can be wrong. The buyer personas, companies and products are fictional;
any resemblance to real people or businesses is coincidental. The software is provided "as is",
without warranty, and the author is not liable for its use. You must follow the terms of whichever
AI provider you connect, including their age and acceptable-use rules.

## Code license
See `LICENSE`.

## Third-party software
React and React DOM (MIT), Vite (MIT), Vitest (MIT), @vitejs/plugin-react (MIT). Production
dependencies are all MIT. No model weights are bundled; models run at the provider you choose.
Inter typeface (SIL Open Font License 1.1, self-hosted; license text in `src/ui/kb/fonts/OFL-Inter.txt`). GitHub mark from Octicons (MIT).

