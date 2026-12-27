import * as vscode from 'vscode';

/**
 * A cat for a task that just ended. The caption is what the cat "says" on the GIF.
 * A sad cat is one that fails at something too.
 */
export type TaskCat = { title: string; caption: string; sad: boolean };

// The exit codes of a task that was stopped, with Ctrl+C for example. It did not fail.
const STOPPED = [130, 143];

/** The cat that a finished task gets, or undefined if it gets none. */
export const getTaskCat = (
  group: vscode.TaskGroup | undefined,
  exitCode: number | undefined
): TaskCat | undefined => {
  if (exitCode === undefined || STOPPED.includes(exitCode)) {return undefined;}

  let name: string;
  if (group?.id === vscode.TaskGroup.Build.id) {name = 'Build';}
  else if (group?.id === vscode.TaskGroup.Test.id) {name = 'Tests';}
  else {return undefined;}

  return exitCode === 0
    ? { title: 'Have a cat 🎉', caption: `${name} passed!`, sad: false }
    : { title: 'This cat knows the feeling 😿', caption: `${name} failed`, sad: true };
};
