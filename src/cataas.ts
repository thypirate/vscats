import { fetchWithTimeout } from './fetchWithTimeout';

/** Gets the address of a random cat GIF from https://cataas.com, which needs no API key. */
export const fetchCataasGifUrl = async (): Promise<string> => {
  const result = await fetchWithTimeout('https://cataas.com/cat/gif?json=true');

  if (!result.ok) {
    throw new Error(`Failed to fetch GIF: ${result.status} ${result.statusText}`);
  }

  const cat = (await result.json()) as { url?: string };
  if (!cat.url) {
    throw new Error('Failed to fetch GIF: Cataas sent no image address');
  }
  return cat.url;
};
