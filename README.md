# VSCats

A random cat gif generator for your cat needs 😄

![The VSCats panel: a new cat, a saved favourite, a cat that says "Build passed!" and one that says "Tests failed"](media/demo.gif)

## Run it

VSCats is not on the VS Code Marketplace. To run it from the code, you need [Node.js](https://nodejs.org) and VS Code 1.105 or newer.

1. Clone this repo and run `npm install` in its folder.
2. Open the folder in VS Code and press **F5**. A second VS Code window opens.
3. In that window, click the cat icon in the bar on the left.

To see a cat for a task, press **Cmd+Shift+B** (**Ctrl+Shift+B** on Windows and Linux) in the second window. Run the tests with `npm test`; the first time, it downloads a copy of VS Code.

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

## License

The code is under the [MIT license](LICENSE). The GIFs are not part of it: they belong to their owners, including the ones in the recording above.
