import * as vscode from 'vscode';

/** A cat in the panel. The still is a small picture of it for the list of favourites. */
export type CatGif = { url: string; title: string; still: string };

const FAVOURITES = 'favourites';

export const getFavourites = (context: vscode.ExtensionContext): CatGif[] =>
  context.globalState.get<CatGif[]>(FAVOURITES) ?? [];

/** Saves a cat, newest first, or removes it if it was saved already. */
export const toggleFavourite = async (
  context: vscode.ExtensionContext,
  gif: CatGif
): Promise<void> => {
  const favourites = getFavourites(context);
  const others = favourites.filter((favourite) => favourite.url !== gif.url);
  await context.globalState.update(
    FAVOURITES,
    others.length < favourites.length ? others : [gif, ...favourites]
  );
};
