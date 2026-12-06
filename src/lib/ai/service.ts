// What the screens call. Loaded on demand (`import()`), so none of the AI code is in the first
// load. Every function reads the configuration itself and throws `AiOffError` before any
// request when AI is off.
import { select } from '#lib/db/index.ts';
import { garmentFromRow, type Garment } from '#lib/garments/types.ts';
import { loadProfile } from '#lib/profile/profile.ts';
import { AiNoGarmentsError, AiOffError, chat, testConnection, type ChatOptions } from './client.ts';
import { isReady, type AiConfig } from './config.ts';
import { prepareImage } from './image.ts';
import {
  parseGarmentAnalysis,
  parseOutfitMatch,
  parseSuggestions,
  type GarmentAnalysis,
  type OutfitMatch
} from './parse.ts';
import { GARMENT_PHOTO, outfitPhotoPrompt, stylistPrompt, styled } from './prompts.ts';
import { loadAiConfig } from './store.ts';
import { addSuggestionSet, type SuggestionSet } from './suggestions.ts';

async function ready(): Promise<AiConfig> {
  const config = await loadAiConfig();
  if (!isReady(config)) throw new AiOffError();
  return config;
}

async function allGarments(): Promise<Garment[]> {
  return (await select('SELECT * FROM garments')).map(garmentFromRow);
}

/** Asks the stylist and keeps the answer in the history. Never sends the wearer's name. */
export async function askStylist(question: string, opts?: ChatOptions): Promise<SuggestionSet> {
  const config = await ready();
  const garments = styled(await allGarments());
  if (garments.length === 0) throw new AiNoGarmentsError();
  const prompt = stylistPrompt(question, garments, await loadProfile(), new Date());
  const { text } = await chat(config, { prompt }, opts);
  const suggestions = parseSuggestions(text, new Set(garments.map((g) => g.id)));
  // An empty answer is shown but not kept.
  if (suggestions.length === 0) {
    return { id: '', question: question.trim(), createdAt: new Date().toISOString(), suggestions };
  }
  return addSuggestionSet(question, suggestions);
}

export async function analyzeGarmentPhoto(
  photo: Blob,
  opts?: ChatOptions
): Promise<GarmentAnalysis> {
  const config = await ready();
  const image = await prepareImage(photo);
  const { text } = await chat(config, { prompt: GARMENT_PHOTO, image }, opts);
  return parseGarmentAnalysis(text);
}

export async function analyzeOutfitPhoto(photo: Blob, opts?: ChatOptions): Promise<OutfitMatch> {
  const config = await ready();
  const garments = styled(await allGarments());
  const image = await prepareImage(photo);
  const { text } = await chat(config, { prompt: outfitPhotoPrompt(garments), image }, opts);
  return parseOutfitMatch(text, new Set(garments.map((g) => g.id)));
}

/** For the Test button: the model that answered. Uses the settings as they are on screen. */
export { testConnection };
