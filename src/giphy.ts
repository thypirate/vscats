import * as vscode from 'vscode';
import { fetchWithTimeout } from './fetchWithTimeout';

export type GiphyResponse = {
  data: {
    id: string;
    title: string;
    images: {
      original: { url: string };
      downsized: { url: string };
      preview_gif: { url: string };
      fixed_width_small_still?: { url: string };
    };
  };
};

const API_KEY = "giphyApiKey";

const promptForApiKey = async (prompt: string): Promise<string | undefined> => {
  const apiKey = await vscode.window.showInputBox({
    prompt,
    ignoreFocusOut: true,
    password: true
  });
  return apiKey?.trim() || undefined;
};

/** Earlier versions kept the key in globalState, which is plain text. Moves it to secret storage. */
export const moveLegacyApiKey = async (context: vscode.ExtensionContext): Promise<void> => {
  const legacyKey = context.globalState.get<string>(API_KEY);
  if (legacyKey) {
    if (!(await context.secrets.get(API_KEY))) {
      await context.secrets.store(API_KEY, legacyKey);
    }
    await context.globalState.update(API_KEY, undefined);
  }
};

const getStoredApiKey = async (context: vscode.ExtensionContext): Promise<string | undefined> => {
  await moveLegacyApiKey(context);
  return context.secrets.get(API_KEY);
};

/** Asks for a new key and stores it. Returns false, keeping the old key, if the user cancels. */
export const setApiKey = async (context: vscode.ExtensionContext): Promise<boolean> => {
  const apiKey = await promptForApiKey('Enter your Giphy API key');
  if (!apiKey) {return false;}
  // Clears any plain-text copy first, so it cannot outlive the new key.
  await moveLegacyApiKey(context);
  await context.secrets.store(API_KEY, apiKey);
  return true;
};

export const fetchGifFromAPI = async (
  searchTerm: string,
  context: vscode.ExtensionContext
): Promise<GiphyResponse> => {
  const storedKey = await getStoredApiKey(context);
  let apiKey = storedKey ?? await promptForApiKey('Enter your Giphy API key');

  while (apiKey) {
    const result = await fetchWithTimeout(
      `https://api.giphy.com/v1/gifs/random?tag=${encodeURIComponent(
        searchTerm
      )}&api_key=${encodeURIComponent(apiKey)}`
    );

    if (result.status === 401 || result.status === 403) {
      apiKey = await promptForApiKey('Giphy rejected that API key. Enter another one');
      continue;
    }

    if (!result.ok) {
      throw new Error(`Failed to fetch GIF: ${result.status} ${result.statusText}`);
    }

    // Only a key that Giphy accepted is saved.
    if (apiKey !== storedKey) {
      await context.secrets.store(API_KEY, apiKey);
      vscode.window.showInformationMessage('Giphy API key saved!');
    }

    return (await result.json()) as GiphyResponse;
  }

  throw new Error('API key is required');
};
