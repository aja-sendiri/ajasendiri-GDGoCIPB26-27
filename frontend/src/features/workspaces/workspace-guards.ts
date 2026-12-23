import { resolveActiveWorkspaceId, type Workspace } from './workspaces.types';

export function shouldApplyWorkspaceLoadResult(
  requestSeq: number,
  latestSeq: number,
  targetUserId: string,
  currentUserId: string | null,
  aborted: boolean,
): boolean {
  return !aborted && requestSeq === latestSeq && targetUserId === currentUserId;
}

export function shouldApplyWorkspaceMutation(
  requestUserId: string | null,
  currentUserId: string | null,
): boolean {
  return requestUserId !== null && requestUserId === currentUserId;
}

export function sortWorkspaces(items: readonly Workspace[]): Workspace[] {
  return [...items].sort((left, right) => {
    if (left.is_default !== right.is_default) {
      return left.is_default ? -1 : 1;
    }
    return left.created_at.localeCompare(right.created_at);
  });
}

export function computeAfterDeleteWorkspaces(
  currentWorkspaces: readonly Workspace[],
  currentActiveId: string | null,
  deletedId: string,
): {
  readonly remaining: Workspace[];
  readonly nextActiveId: string | null;
} {
  const remaining = sortWorkspaces(currentWorkspaces.filter((item) => item.id !== deletedId));
  const nextActiveId =
    currentActiveId === deletedId
      ? resolveActiveWorkspaceId(remaining, null)
      : currentActiveId;
  return { remaining, nextActiveId };
}
