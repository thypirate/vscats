import * as vscode from "vscode";
import { fetchCataasGifUrl, getCataasStillUrl } from "./cataas";
import { escapeHtml } from "./escapeHtml";
import { CatGif, getFavourites, toggleFavourite } from "./favourites";
import { getNonce } from "./getNonce";
import { fetchGifFromAPI } from "./giphy";
import { TaskCat } from "./taskCats";

const DEFAULT_TITLE = "Random Cat GIF";
const MAX_IMAGE_RETRIES = 3;
const LOADING_TEXT = "fetching a cat... 🐾";

export class SidebarProvider implements vscode.WebviewViewProvider {
  _view?: vscode.WebviewView;
  private _loading = false;
  private _imageRetries = 0;
  /** The cat now in the panel. */
  private _gif?: CatGif;
  /** Set while the panel shows a cat for a task. Its title replaces the GIF's own. */
  private _taskCat?: TaskCat;
  /** The number of the page now in the panel. Every render makes a new page. */
  private _page = 0;

  constructor(
    private readonly _extensionUri: vscode.Uri,
    private readonly _context: vscode.ExtensionContext
  ) {}
  public resolveWebviewView(webviewView: vscode.WebviewView) {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri],
    };

    webviewView.onDidDispose(() => {
      if (this._view === webviewView) {
        this._view = undefined;
        this._taskCat = undefined;
      }
    });

    webviewView.webview.onDidReceiveMessage(async (data) => {
      if (data.type === "refresh") {
        await this._refresh();
      } else if (data.type === "imageFailed") {
        await this._retryImage();
      } else if (data.type === "ready") {
        this._sendFavourites();
      } else if (data.type === "toggleFavourite") {
        // The address is checked, because a new cat can arrive just before a click on the old one.
        if (this._gif && this._gif.url === data.url) {
          await toggleFavourite(this._context, this._gif);
          this._sendFavourites();
        }
      } else if (data.type === "showFavourite") {
        this._showFavourite(data.url);
      }
    });

    // Without this the panel is blank until the first GIF address arrives.
    this._render({ loading: true });
    void this._refresh(this._taskCat);
  }

  /** Opens the sidebar if needed, without taking the focus, and shows a new GIF. */
  public async showAndRefresh(taskCat?: TaskCat) {
    if (!this._view) {
      // Opening the view resolves it, and that loads the first GIF.
      this._taskCat = taskCat;
      await vscode.commands.executeCommand("vscats-sidebar.focus", { preserveFocus: true });
      return;
    }
    this._view.show(true);
    await this._refresh(taskCat);
  }

  /** Shows a new GIF, but does not open the sidebar. */
  public async refreshIfOpen() {
    if (this._view) {
      await this._refresh();
    }
  }

  private _sendFavourites() {
    const favourites = getFavourites(this._context);
    void this._view?.webview.postMessage({
      type: "favourites",
      favourites,
      saved: favourites.some((favourite) => favourite.url === this._gif?.url),
    });
  }

  private _showFavourite(url: string) {
    const gif = getFavourites(this._context).find((favourite) => favourite.url === url);
    // A cat that is on its way would replace the favourite at once.
    if (gif && !this._loading) {
      this._taskCat = undefined;
      this._render({ gif });
    }
  }

  private async _offerToRemove(gif: CatGif) {
    const remove = "Remove from favourites";
    const answer = await vscode.window.showErrorMessage(
      "This favourite cat could not be loaded.", remove
    );
    const stillSaved = getFavourites(this._context).some((favourite) => favourite.url === gif.url);
    if (answer === remove && stillSaved) {
      await toggleFavourite(this._context, gif);
      this._sendFavourites();
    }
  }

  /** Some Cataas addresses always fail, because the image is too large for its server. */
  private async _retryImage() {
    const gif = this._gif;
    if (gif && getFavourites(this._context).some((favourite) => favourite.url === gif.url)) {
      // Another random cat is no answer to a click on a favourite.
      this._render({});
      await this._offerToRemove(gif);
      return;
    }
    if (this._imageRetries >= MAX_IMAGE_RETRIES) {
      vscode.window.showErrorMessage("The cat GIFs could not be loaded. Try again later.");
      this._render({});
      return;
    }
    await this._refresh(this._taskCat, this._imageRetries + 1);
  }

  private async _refresh(taskCat?: TaskCat, imageRetries = 0) {
    // One request at a time, so repeated clicks cannot open several key prompts.
    if (this._loading) {
      return;
    }
    this._loading = true;
    this._taskCat = taskCat;
    this._imageRetries = imageRetries;
    // Keeps the current cat on screen while the next one is found.
    void this._view?.webview.postMessage({ type: "loading", page: this._page });
    try {
      await this._loadGif();
    } finally {
      this._loading = false;
    }
  }

  private async _loadGif() {
    let gif: CatGif | undefined;
    try {
      gif = await this._fetchGif();
    } catch (err) {
      vscode.window.showErrorMessage(String(err));
    }
    this._render({ gif });
  }

  private async _fetchGif(): Promise<CatGif> {
    const sad = this._taskCat?.sad ?? false;
    const source = vscode.workspace.getConfiguration("vscats").get<string>("source");
    if (source === "giphy") {
      const gif = await fetchGifFromAPI(sad ? "cat fail" : "funny cute cats", this._context);
      const { original, fixed_width_small_still: still } = gif.data.images;
      return {
        url: original.url,
        title: gif.data.title || DEFAULT_TITLE,
        still: still?.url ?? original.url,
      };
    }
    const url = await fetchCataasGifUrl(sad);
    return { url, title: DEFAULT_TITLE, still: getCataasStillUrl(url) };
  }

  private _render({ gif, loading = false }: { gif?: CatGif; loading?: boolean }) {
    // The view may have been closed or replaced while the request was running.
    const webview = this._view?.webview;
    if (!webview) {
      return;
    }

    this._page++;
    this._gif = gif;
    const title = escapeHtml(this._taskCat?.title ?? gif?.title ?? "");
    // Cataas can write on a GIF too, but that can take over 10 seconds.
    const caption = escapeHtml(this._taskCat?.caption ?? "");
    const nonce = getNonce();
    const styleResetUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, "media", "reset.css")
    );
    const styleVSCodeUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, "media", "vscode.css")
    );

    webview.html = `<!DOCTYPE html>
       <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta http-equiv="Content-Security-Policy"
            content="img-src https://cataas.com https://*.giphy.com; style-src 'unsafe-inline' ${
              webview.cspSource
            }; script-src 'nonce-${nonce}';" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <link href="${styleResetUri}" rel="stylesheet" />
          <link href="${styleVSCodeUri}" rel="stylesheet" />
          <title>VS Cats</title>
        </head>
        <body style="padding:10px; text-align:center;">
          <h3>${title}</h3>
          ${
            gif
              ? `<div class="cat">
              <img id="cat" alt="${escapeHtml(gif.title)}" src="${escapeHtml(gif.url)}" style="width:100%; border-radius:8px;" />
              <p id="caption" class="caption" hidden>${caption}</p>
            </div>`
              : ""
          }
          <p id="status" role="status">${gif || loading ? LOADING_TEXT : "No GIF available"}</p>
          <div style="margin-top:10px;">
            <button id="refresh" ${loading ? "disabled" : ""}>more cats pls</button>
            <button id="save" class="secondary" aria-pressed="false" ${gif ? "" : "hidden"}>♡ save this cat</button>
          </div>
          <div id="favourites" class="favourites" role="group" aria-label="Favourite cats"></div>
          <script nonce="${nonce}">
            const vscode = acquireVsCodeApi();
            const button = document.getElementById("refresh");
            const status = document.getElementById("status");
            button.addEventListener("click", () => {
              vscode.postMessage({ type: "refresh" });
            });
            const save = document.getElementById("save");
            save.addEventListener("click", () => {
              vscode.postMessage({ type: "toggleFavourite", url: document.getElementById("cat").getAttribute("src") });
            });
            const showFavourites = ({ favourites, saved }) => {
              save.textContent = saved ? "♥ saved" : "♡ save this cat";
              save.setAttribute("aria-pressed", String(saved));
              document.getElementById("favourites").replaceChildren(...favourites.map((favourite) => {
                const still = document.createElement("img");
                still.src = favourite.still;
                still.alt = favourite.title;
                still.loading = "lazy";
                const show = document.createElement("button");
                show.title = "Show this cat";
                show.append(still);
                show.addEventListener("click", () => {
                  vscode.postMessage({ type: "showFavourite", url: favourite.url });
                });
                return show;
              }));
            };
            // The extension replaces this page when the request ends, which resets both.
            window.addEventListener("message", (event) => {
              // VS Code can deliver a message late, to the page after the one it was meant for.
              if (event.data.type === "loading" && event.data.page === ${this._page}) {
                button.disabled = true;
                status.textContent = "${LOADING_TEXT}";
                status.hidden = false;
              } else if (event.data.type === "favourites") {
                showFavourites(event.data);
              }
            });
            vscode.postMessage({ type: "ready" });
            const cat = document.getElementById("cat");
            if (cat) {
              const reportFailure = () => vscode.postMessage({ type: "imageFailed" });
              const showCat = () => {
                document.getElementById("caption").hidden = false;
                // While the button is disabled, the text belongs to the next cat.
                status.hidden = !button.disabled;
              };
              if (!cat.complete) {
                cat.addEventListener("load", showCat);
                cat.addEventListener("error", reportFailure);
              } else if (cat.naturalWidth === 0) {
                reportFailure();
              } else {
                showCat();
              }
            }
          </script>
        </body>
      </html>`;
  }
}
