import { fetchWithTimeout } from './fetchWithTimeout';

/**
 * The address of a small still picture of a Cataas GIF. Cataas sends every frame below the other
 * in one tall picture, so the panel must show only the top of it.
 */
export const getCataasStillUrl = (gifUrl: string): string => {
  const url = new URL(gifUrl);
  url.search = '?width=96&height=96&fit=cover&format=jpeg';
  return url.toString();
};

/**
 * Gets the address of a random cat GIF from https://cataas.com, which needs no API key.
 * A sad cat is one with the "fail" tag, because no GIF there has the "sad" tag.
 */
export const fetchCataasGifUrl = async (sad = false): Promise<string> => {
  const result = await fetchWithTimeout(
    `https://cataas.com/cat/${sad ? 'gif,fail' : 'gif'}?json=true`
  );

  if (!result.ok) {
    throw new Error(`Failed to fetch GIF: ${result.status} ${result.statusText}`);
  }

  const cat = (await result.json()) as { url?: string };
  if (!cat.url) {
    throw new Error('Failed to fetch GIF: Cataas sent no image address');
  }
  return cat.url;
};
