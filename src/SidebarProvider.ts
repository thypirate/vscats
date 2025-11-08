import * as vscode from "vscode";
import { getNonce } from "./getNonce";
import { fetchGifFromAPI } from "./giphy";

export class SidebarProvider implements vscode.WebviewViewProvider {
  _view?: vscode.WebviewView;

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

    this._updateHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (data) => {
      if (data.type === "refresh") {
        this._updateHtml(webviewView.webview);
      }
    });
  }
  
  private async _updateHtml(webview: vscode.Webview) {
    const nonce = getNonce();
     //clearApiKey(this._context); // For testing purposes, clear API key on each refresh
    
    let gifUrl = "";
    let title = "";

    try {
      const gif = await fetchGifFromAPI("funny cute cats", this._context);
      gifUrl = gif.data.images.original.url;
      title = gif.data.title || "Random Cat GIF";
    } catch (err) {
      vscode.window.showErrorMessage(String(err));
    }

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
            content="img-src https: data:; style-src 'unsafe-inline' ${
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
            gifUrl
              ? `<img src="${gifUrl}" style="width:100%; border-radius:8px;" />`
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
