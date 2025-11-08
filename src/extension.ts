import * as vscode from 'vscode';
import { SidebarProvider } from './SidebarProvider';

export function activate(context: vscode.ExtensionContext) {

	console.log('Congratulations, your extension "vscats" is now active!');
	const sidebarProvider = new SidebarProvider(context.extensionUri, context);
	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider("vscats-sidebar", sidebarProvider)
	);
}

export function deactivate() {}
