import * as vscode from 'vscode';

/** The title for a reward cat, or undefined if the task did not earn one. */
export const getRewardTitle = (
  group: vscode.TaskGroup | undefined,
  exitCode: number | undefined
): string | undefined => {
  if (exitCode !== 0) {return undefined;}
  if (group?.id === vscode.TaskGroup.Build.id) {return 'Build passed! Have a cat 🎉';}
  if (group?.id === vscode.TaskGroup.Test.id) {return 'Tests passed! Have a cat 🎉';}
  return undefined;
};
