# AI

AI is optional and off by default. Nothing is sent anywhere until you turn it on in
Settings → AI and use a feature that needs it (the stylist, filling a garment from a photo,
finding garments in a photo of a look). Each of those screens says it is online.

## What is sent

- **Stylist:** your question, today's date, your age, gender and skin tone if you set them (never
  your name), and a list of the pieces in your wardrobe and the ones you are trying
  (id, name, type, color, brand, occasion, material).
- **Photo features:** the photo, shrunk to at most 1024 px as a JPEG. The outfit-from-photo feature
  also sends the same garment list, without materials.

## Providers

Any server that speaks the OpenAI chat API (`POST {address}/chat/completions`, images as
`image_url` data URLs). Presets: Gemini (its OpenAI-compatible endpoint), OpenAI, Ollama, and
Custom for anything else (LocalAI, OpenRouter, and so on). The model list is ordered: when a model
answers 429 (quota) or 503 (overloaded), the next one is tried. Models must accept images for the
photo features.

The settings, including the key, live in the `settings` table of the local database under
`ai.*` keys. They are not part of a backup export.

## Browsers and CORS

A web page can only call a server that allows its origin.

- Gemini and OpenAI allow browser calls with a key.
- **Ollama** blocks them by default. Start it with the origin of Sabel allowed, for example
  `OLLAMA_ORIGINS=https://your-sabel.example ollama serve` (or `OLLAMA_ORIGINS=*` on a trusted
  machine). Set it in the service environment if Ollama runs as a service.
- The Android app uses Capacitor's native HTTP (`CapacitorHttp` in `capacitor.config.ts`), which
  is not subject to CORS, so no setting is needed there. Run `npm run cap:sync` after changing it.
