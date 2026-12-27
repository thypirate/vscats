# VSCats

A random cat gif generator for your cat needs 😄

![cat gifs](https://media3.giphy.com/media/v1.Y2lkPTc5MGI3NjExejl5bm81NTY4eHNxOGFxc2pnOXB3ajB1bmRrdTJkMTBjNnF2YnBiYSZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/6ch9soErBeGJhfMje4/giphy.gif)

## Where the cats come from

- **[Cataas](https://cataas.com)** is the default. It needs no API key.
- **[Giphy](https://giphy.com)** is optional and needs your own API key. Run **VSCats: Set Giphy API Key** to add the key and switch to Giphy.

To switch back, change the `vscats.source` setting.

## Favourite cats

Press **♡ save this cat** to keep a cat. Your favourites are at the bottom of the panel: click one to see it again. Press **♥ saved** to remove the cat you are looking at.

## Cats for your tasks

- **Reward cats:** when a build or test task succeeds, the panel opens with a new cat. Turn this off with the `vscats.rewardCats` setting.
- **Sad cats:** when it fails, you get a cat that fails at something too. Turn this off with the `vscats.sadCats` setting.

The cat tells you the result right on the GIF. The task must be in the `build` or `test` group.
