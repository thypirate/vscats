import * as vscode from 'vscode';
import { SidebarProvider } from './SidebarProvider';
import { setApiKey } from './giphy';

export function activate(context: vscode.ExtensionContext) {
	const sidebarProvider = new SidebarProvider(context.extensionUri, context);
	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider("vscats-sidebar", sidebarProvider),
		vscode.commands.registerCommand("vscats.refresh", () => sidebarProvider.showAndRefresh()),
		vscode.commands.registerCommand("vscats.setApiKey", async () => {
			if (await setApiKey(context)) {
				await sidebarProvider.showAndRefresh();
			}
		})
	);
}

export function deactivate() {}
