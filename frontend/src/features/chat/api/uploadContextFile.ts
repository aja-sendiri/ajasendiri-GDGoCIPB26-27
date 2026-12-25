import { apiRequest } from '@/lib/api-client';
import {
  isContextCreateResource,
  type ContextCreateResource,
  type ContextFileScope,
} from '../types/schema';

export interface UploadContextFileParams {
  readonly file: File;
  readonly workspaceId?: string | null;
  readonly scope?: ContextFileScope;
  readonly signal?: AbortSignal;
}

export async function uploadContextFile(
  params: UploadContextFileParams,
): Promise<ContextCreateResource> {
  const formData = new FormData();
  formData.append('file', params.file);
  if (params.workspaceId !== undefined && params.workspaceId !== null) {
    formData.append('workspace_id', params.workspaceId);
  }
  if (params.scope !== undefined) {
    formData.append('scope', params.scope);
  }

  return apiRequest('/api/contexts/upload', isContextCreateResource, {
    method: 'POST',
    body: formData,
    workspaceId: params.workspaceId,
    signal: params.signal,
  });
}
