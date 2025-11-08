import * as vscode from 'vscode';

export type GiphyResponse = {
  data: {
    id: string;
    title: string;
    images: {
      original: { url: string };
      downsized: { url: string };
      preview_gif: { url: string };
    };
  };
};

export const clearApiKey = async (context: vscode.ExtensionContext) => {
  await context.globalState.update("giphyApiKey", undefined);
};

export const getApiKey = async (context: vscode.ExtensionContext): Promise<string> =>  {
  let apiKey = context.globalState.get<string>('giphyApiKey');
  if (!apiKey) {
    apiKey = await vscode.window.showInputBox({
      prompt: 'Enter your Giphy API key',
      ignoreFocusOut: true,
      password: true
    });
    if (!apiKey) {throw new Error('API key is required');}
    await context.globalState.update('giphyApiKey', apiKey);
    vscode.window.showInformationMessage('Giphy API key saved!');
  }
  return apiKey;
};

export const fetchGifFromAPI = async (
  searchTerm: string,
  context: vscode.ExtensionContext
): Promise<GiphyResponse> => {
  const giphyApiKey = await getApiKey(context);

  const result = await fetch(
    `https://api.giphy.com/v1/gifs/random?tag=${encodeURIComponent(
      searchTerm
    )}&api_key=${giphyApiKey}`
  );

  if (!result.ok) {
    throw new Error(`Failed to fetch GIF: ${result.statusText}`);
  }

  return (await result.json()) as GiphyResponse;
};
