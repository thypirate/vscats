import * as vscode from "vscode";
import { fetchCataasGifUrl } from "./cataas";
import { escapeHtml } from "./escapeHtml";
import { getNonce } from "./getNonce";
import { fetchGifFromAPI } from "./giphy";

type CatGif = { url: string; title: string };

const DEFAULT_TITLE = "Random Cat GIF";
const MAX_IMAGE_RETRIES = 3;

export class SidebarProvider implements vscode.WebviewViewProvider {
  _view?: vscode.WebviewView;
  private _loading = false;
  private _imageRetries = 0;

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
      }
    });

    webviewView.webview.onDidReceiveMessage(async (data) => {
      if (data.type === "refresh") {
        await this._refresh();
      } else if (data.type === "imageFailed") {
        await this._retryImage();
      }
    });

    void this._refresh();
  }

  /** Opens the sidebar if needed and shows a new GIF. */
  public async showAndRefresh() {
    if (!this._view) {
      // Opening the view resolves it, and that loads the first GIF.
      await vscode.commands.executeCommand("vscats-sidebar.focus");
      return;
    }
    this._view.show(true);
    await this._refresh();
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
      this._render();
      return;
    }
    await this._refresh(this._imageRetries + 1);
  }

  private async _refresh(imageRetries = 0) {
    // One request at a time, so repeated clicks cannot open several key prompts.
    if (this._loading) {
      return;
    }
    this._loading = true;
    this._imageRetries = imageRetries;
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
    this._render(gif);
  }

  private async _fetchGif(): Promise<CatGif> {
    const source = vscode.workspace.getConfiguration("vscats").get<string>("source");
    if (source === "giphy") {
      const gif = await fetchGifFromAPI("funny cute cats", this._context);
      return { url: gif.data.images.original.url, title: gif.data.title || DEFAULT_TITLE };
    }
    return { url: await fetchCataasGifUrl(), title: DEFAULT_TITLE };
  }

  private _render(gif?: CatGif) {
    // The view may have been closed or replaced while the request was running.
    const webview = this._view?.webview;
    if (!webview) {
      return;
    }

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
          <h3>${escapeHtml(gif?.title ?? "")}</h3>
          ${
            gif
              ? `<img id="cat" src="${escapeHtml(gif.url)}" style="width:100%; border-radius:8px;" />`
              : "<p>No GIF available</p>"
          }
          <div style="margin-top:10px;">
            <button id="refresh">more cats pls</button>
          </div>
          <script nonce="${nonce}">
            const vscode = acquireVsCodeApi();
            document.getElementById("refresh").addEventListener("click", () => {
              vscode.postMessage({ type: "refresh" });
            });
            const cat = document.getElementById("cat");
            if (cat) {
              const reportFailure = () => vscode.postMessage({ type: "imageFailed" });
              if (cat.complete && cat.naturalWidth === 0) {
                reportFailure();
              } else {
                cat.addEventListener("error", reportFailure);
              }
            }
          </script>
        </body>
      </html>`;
  }
}
