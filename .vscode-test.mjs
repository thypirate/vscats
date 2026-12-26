import { defineConfig } from '@vscode/test-cli';

export default defineConfig({
	files: 'out/test/**/*.test.js',
	// Real tasks can take longer than Mocha's 2 seconds, most of all right after VS Code starts.
	mocha: { timeout: 30_000 },
});
