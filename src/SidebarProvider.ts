import * as vscode from "vscode";
import { escapeHtml } from "./escapeHtml";
import { getNonce } from "./getNonce";
import { fetchGifFromAPI } from "./giphy";

export class SidebarProvider implements vscode.WebviewViewProvider {
  _view?: vscode.WebviewView;
  private _loading = false;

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

  private async _refresh() {
    // One request at a time, so repeated clicks cannot open several key prompts.
    if (this._loading) {
      return;
    }
    this._loading = true;
    try {
      await this._loadGif();
    } finally {
      this._loading = false;
    }
  }

  private async _loadGif() {
    let gifUrl = "";
    let title = "";

    try {
      const gif = await fetchGifFromAPI("funny cute cats", this._context);
      gifUrl = gif.data.images.original.url;
      title = gif.data.title || "Random Cat GIF";
    } catch (err) {
      vscode.window.showErrorMessage(String(err));
    }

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
            content="img-src https://*.giphy.com; style-src 'unsafe-inline' ${
              webview.cspSource
            }; script-src 'nonce-${nonce}';" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <link href="${styleResetUri}" rel="stylesheet" />
          <link href="${styleVSCodeUri}" rel="stylesheet" />
          <title>VS Cats</title>
        </head>
        <body style="padding:10px; text-align:center;">
          <h3>${escapeHtml(title)}</h3>
          ${
            gifUrl
              ? `<img src="${escapeHtml(gifUrl)}" style="width:100%; border-radius:8px;" />`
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
          </script>
        </body>
      </html>`;
  }
}
