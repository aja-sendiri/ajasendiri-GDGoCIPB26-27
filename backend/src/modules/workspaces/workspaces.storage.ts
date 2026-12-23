import { getSupabaseAdmin } from '../../lib/supabase.js';

export const CONTEXT_FILES_BUCKET = 'context-files';
export const STORAGE_REMOVE_CHUNK_SIZE = 100;

export async function removeContextFilesInChunks(
  paths: readonly string[],
): Promise<void> {
  if (paths.length === 0) {
    return;
  }

  const supabase = getSupabaseAdmin();
  for (let offset = 0; offset < paths.length; offset += STORAGE_REMOVE_CHUNK_SIZE) {
    const chunk = paths.slice(offset, offset + STORAGE_REMOVE_CHUNK_SIZE);
    try {
      const { error } = await supabase.storage.from(CONTEXT_FILES_BUCKET).remove(chunk);
      if (error !== null) {
        console.error(
          JSON.stringify({
            event: 'workspace_storage_cleanup_failed',
            bucket: CONTEXT_FILES_BUCKET,
            count: chunk.length,
            message: error.message,
          }),
        );
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(
        JSON.stringify({
          event: 'workspace_storage_cleanup_failed',
          bucket: CONTEXT_FILES_BUCKET,
          count: chunk.length,
          message,
        }),
      );
    }
  }
}
