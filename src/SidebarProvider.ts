import * as vscode from "vscode";
import { fetchCataasGifUrl } from "./cataas";
import { escapeHtml } from "./escapeHtml";
import { getNonce } from "./getNonce";
import { fetchGifFromAPI } from "./giphy";
import { TaskCat } from "./taskCats";

type CatGif = { url: string; title: string };

const DEFAULT_TITLE = "Random Cat GIF";
const MAX_IMAGE_RETRIES = 3;
const LOADING_TEXT = "fetching a cat... 🐾";

export class SidebarProvider implements vscode.WebviewViewProvider {
  _view?: vscode.WebviewView;
  private _loading = false;
  private _imageRetries = 0;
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

  /** Some Cataas addresses always fail, because the image is too large for its server. */
  private async _retryImage() {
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
      return { url: gif.data.images.original.url, title: gif.data.title || DEFAULT_TITLE };
    }
    return { url: await fetchCataasGifUrl(sad), title: DEFAULT_TITLE };
  }

  private _render({ gif, loading = false }: { gif?: CatGif; loading?: boolean }) {
    // The view may have been closed or replaced while the request was running.
    const webview = this._view?.webview;
    if (!webview) {
      return;
    }

    this._page++;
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
          </div>
          <script nonce="${nonce}">
            const vscode = acquireVsCodeApi();
            const button = document.getElementById("refresh");
            const status = document.getElementById("status");
            button.addEventListener("click", () => {
              vscode.postMessage({ type: "refresh" });
            });
            // The extension replaces this page when the request ends, which resets both.
            window.addEventListener("message", (event) => {
              // VS Code can deliver a message late, to the page after the one it was meant for.
              if (event.data.type === "loading" && event.data.page === ${this._page}) {
                button.disabled = true;
                status.textContent = "${LOADING_TEXT}";
                status.hidden = false;
              }
            });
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
