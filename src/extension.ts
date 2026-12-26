import * as vscode from 'vscode';
import { SidebarProvider } from './SidebarProvider';
import { moveLegacyApiKey, setApiKey } from './giphy';
import { getRewardTitle } from './rewards';

export function activate(context: vscode.ExtensionContext) {
	const sidebarProvider = new SidebarProvider(context.extensionUri, context);
	// Runs for every source, so a plain-text key does not stay behind when Giphy is not in use.
	void moveLegacyApiKey(context);

	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider("vscats-sidebar", sidebarProvider),
		vscode.commands.registerCommand("vscats.refresh", () => sidebarProvider.showAndRefresh()),
		vscode.commands.registerCommand("vscats.setApiKey", async () => {
			if (await setApiKey(context)) {
				// Someone who sets a Giphy key wants to use Giphy.
				await vscode.workspace.getConfiguration("vscats")
					.update("source", "giphy", vscode.ConfigurationTarget.Global);
				await sidebarProvider.showAndRefresh();
			}
		}),
		vscode.workspace.onDidChangeConfiguration(async (event) => {
			if (event.affectsConfiguration("vscats.source")) {
				await sidebarProvider.refreshIfOpen();
			}
		}),
		vscode.tasks.onDidEndTaskProcess(async (event) => {
			const title = getRewardTitle(event.execution.task.group, event.exitCode);
			if (title && vscode.workspace.getConfiguration("vscats").get<boolean>("rewardCats")) {
				await sidebarProvider.showAndRefresh(title);
			}
		})
	);
}

export function deactivate() {}
