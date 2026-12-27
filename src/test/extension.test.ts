import * as assert from 'assert';
import * as vscode from 'vscode';
import { escapeHtml } from '../escapeHtml';
import { getFavourites, toggleFavourite } from '../favourites';
import { fetchWithTimeout } from '../fetchWithTimeout';
import { fetchGifFromAPI } from '../giphy';
import { SidebarProvider } from '../SidebarProvider';
import { getTaskCat } from '../taskCats';

// Requests to the cat sites go to this list and get a fake answer.
let requests: string[] = [];
let answer: (url: string) => Response;
const realFetch = globalThis.fetch;
const realShowInputBox = vscode.window.showInputBox;
const realShowErrorMessage = vscode.window.showErrorMessage;

const waitFor = async (condition: () => boolean) => {
  const end = Date.now() + 20_000;
  while (!condition()) {
    assert.ok(Date.now() < end, 'timed out');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

setup(() => {
  requests = [];
  // No image address: the panel would load it from the real site, and ask again if that failed.
  answer = () => Response.json({});
  globalThis.fetch = async (input, init) => {
    // VS Code's own extensions share this fetch, so leave their requests alone.
    if (!/^https:\/\/(cataas|api\.giphy)\.com\//.test(String(input))) {
      return realFetch(input, init);
    }
    requests.push(String(input));
    return answer(String(input));
  };
});

teardown(() => {
  globalThis.fetch = realFetch;
  vscode.window.showInputBox = realShowInputBox;
  vscode.window.showErrorMessage = realShowErrorMessage;
});

suite('escapeHtml', () => {
  test('escapes every special character', () => {
    assert.strictEqual(escapeHtml(`<b a="1">&'`), '&lt;b a=&quot;1&quot;&gt;&amp;&#39;');
  });
});

suite('fetchWithTimeout', () => {
  test('ends even when fetch hangs and ignores the abort signal', async () => {
    globalThis.fetch = () => new Promise<Response>(() => undefined);
    await assert.rejects(fetchWithTimeout('https://cataas.com/cat', 50), /No answer from cataas\.com/);
  });
});

suite('Giphy key', () => {
  const fakeContext = (secrets: Map<string, string>) => ({
    secrets: {
      get: async (key: string) => secrets.get(key),
      store: async (key: string, value: string) => { secrets.set(key, value); }
    },
    globalState: { get: () => undefined }
  }) as unknown as vscode.ExtensionContext;

  test('a rejected key is not saved, and an accepted one is', async () => {
    const typed = ['wrong', 'right'];
    vscode.window.showInputBox = async () => typed.shift();
    answer = (url) => url.includes('api_key=wrong')
      ? new Response('', { status: 401 })
      : Response.json({ data: {} });

    const secrets = new Map<string, string>();
    await fetchGifFromAPI('cats', fakeContext(secrets));

    assert.strictEqual(requests.length, 2);
    assert.deepStrictEqual([...secrets.values()], ['right']);
  });
});

suite('Favourites', () => {
  const cat = (name: string) => ({ url: `https://cataas.com/cat/${name}`, title: name, still: '' });
  const fakeContext = () => {
    const state = new Map<string, unknown>();
    return {
      globalState: {
        get: (key: string) => state.get(key),
        update: async (key: string, value: unknown) => { state.set(key, value); }
      }
    } as unknown as vscode.ExtensionContext;
  };

  test('a cat is saved, newest first, and removed the second time', async () => {
    const context = fakeContext();
    const titles = () => getFavourites(context).map((favourite) => favourite.title);

    assert.deepStrictEqual(titles(), []);
    await toggleFavourite(context, cat('first'));
    await toggleFavourite(context, cat('second'));
    assert.deepStrictEqual(titles(), ['second', 'first']);
    await toggleFavourite(context, cat('first'));
    assert.deepStrictEqual(titles(), ['second']);
  });

  test('a favourite that no longer loads can be removed', async () => {
    const context = fakeContext();
    await toggleFavourite(context, cat('gone'));
    let html = '';
    let send: (message: object) => Promise<void> = async () => undefined;
    const webview = {
      set html(page: string) { html = page; },
      asWebviewUri: (uri: vscode.Uri) => uri,
      onDidReceiveMessage: (listener: typeof send) => { send = listener; },
      postMessage: async () => true
    };
    const view = { webview, onDidDispose: () => undefined } as unknown as vscode.WebviewView;
    new SidebarProvider(vscode.Uri.file('/'), context).resolveWebviewView(view);
    await waitFor(() => html.includes('No GIF available'));

    await send({ type: 'showFavourite', url: cat('gone').url });
    assert.ok(html.includes(cat('gone').url));

    requests = [];
    vscode.window.showErrorMessage = (async (_text: string, button: string) => button) as never;
    await send({ type: 'imageFailed' });
    assert.deepStrictEqual(getFavourites(context), []);
    assert.deepStrictEqual(requests, [], 'it must not ask for a random cat instead');
  });
});

suite('getTaskCat', () => {
  test('a build or test task gets a happy or a sad cat', () => {
    assert.match(getTaskCat(vscode.TaskGroup.Build, 0)?.caption ?? '', /^Build passed/);
    assert.match(getTaskCat(vscode.TaskGroup.Test, 0)?.caption ?? '', /^Tests passed/);
    assert.match(getTaskCat(vscode.TaskGroup.Test, 1)?.caption ?? '', /^Tests failed/);
    assert.strictEqual(getTaskCat(vscode.TaskGroup.Build, 0)?.sad, false);
    assert.strictEqual(getTaskCat(vscode.TaskGroup.Build, 2)?.sad, true);
  });

  test('other tasks and stopped tasks get no cat', () => {
    assert.strictEqual(getTaskCat(vscode.TaskGroup.Clean, 1), undefined);
    assert.strictEqual(getTaskCat(undefined, 0), undefined);
    assert.strictEqual(getTaskCat(vscode.TaskGroup.Build, undefined), undefined);
    assert.strictEqual(getTaskCat(vscode.TaskGroup.Build, 130), undefined);
  });
});

suite('Loading state', () => {
  test('a late loading message does not match the page that shows the cat', async () => {
    const pages: string[] = [];
    const messages: { page: number }[] = [];
    const webview = {
      set html(page: string) { pages.push(page); },
      asWebviewUri: (uri: vscode.Uri) => uri,
      onDidReceiveMessage: () => undefined,
      postMessage: async (message: { page: number }) => { messages.push(message); }
    };
    const view = { webview, onDidDispose: () => undefined } as unknown as vscode.WebviewView;

    const provider = new SidebarProvider(vscode.Uri.file('/'), {} as vscode.ExtensionContext);
    provider.resolveWebviewView(view);
    await waitFor(() => pages.length === 2);

    const check = `event.data.page === ${messages[0].page})`;
    assert.ok(pages[0].includes(check), 'the loading page must accept the message');
    assert.ok(!pages[1].includes(check), 'the next page must ignore it');
  });
});

suite('Extension in VS Code', () => {
  const settings = () => vscode.workspace.getConfiguration('vscats');

  const runBuildTask = async (exitCode: number) => {
    const task = new vscode.Task(
      { type: 'process' }, vscode.TaskScope.Global, `exit ${exitCode}`, 'vscats-test',
      new vscode.ProcessExecution(process.execPath, ['-e', `process.exit(${exitCode})`], {
        env: { ELECTRON_RUN_AS_NODE: '1' }
      })
    );
    task.group = vscode.TaskGroup.Build;
    task.presentationOptions = { reveal: vscode.TaskRevealKind.Never };

    let ended: number | undefined;
    const listener = vscode.tasks.onDidEndTaskProcess((event) => {
      if (event.execution.task.name === task.name) {ended = event.exitCode;}
    });
    await vscode.tasks.executeTask(task);
    await waitFor(() => ended !== undefined);
    listener.dispose();
    assert.strictEqual(ended, exitCode);
    // Gives an unwanted request the time to show up.
    await new Promise((resolve) => setTimeout(resolve, 500));
  };

  suiteSetup(async () => {
    const extension = vscode.extensions.all.find((item) => item.packageJSON.name === 'vscats');
    assert.ok(extension, 'vscats is not loaded');
    await extension.activate();
  });

  teardown(async () => {
    await settings().update('rewardCats', undefined, vscode.ConfigurationTarget.Global);
    await settings().update('sadCats', undefined, vscode.ConfigurationTarget.Global);
  });

  test('a task that succeeds opens the panel with a cat', async () => {
    await runBuildTask(0);
    await waitFor(() => requests.length > 0);
    assert.deepStrictEqual(requests, ['https://cataas.com/cat/gif?json=true']);
  });

  test('a task that fails gets a sad cat', async () => {
    await runBuildTask(1);
    await waitFor(() => requests.length > 0);
    assert.deepStrictEqual(requests, ['https://cataas.com/cat/gif,fail?json=true']);
  });

  test('each setting turns off its own cats', async () => {
    await settings().update('rewardCats', false, vscode.ConfigurationTarget.Global);
    await runBuildTask(0);
    assert.deepStrictEqual(requests, []);

    await settings().update('sadCats', false, vscode.ConfigurationTarget.Global);
    await runBuildTask(1);
    assert.deepStrictEqual(requests, []);
  });

  test('the Refresh command gets one new cat', async () => {
    await vscode.commands.executeCommand('vscats.refresh');
    await waitFor(() => requests.length > 0);
    assert.strictEqual(requests.length, 1);
  });
});
