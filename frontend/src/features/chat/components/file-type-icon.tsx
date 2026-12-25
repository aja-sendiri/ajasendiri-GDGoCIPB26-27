import {
  FileArchiveIcon,
  FileIcon,
  FileImageIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
} from 'lucide-react';
import {
  resolveFileTypeIconKind,
  type FileTypeIconInput,
} from '../utils/file-type-icon';

export interface FileTypeIconProps extends FileTypeIconInput {
  readonly className?: string | undefined;
}

export function FileTypeIcon({
  fileName,
  mimeType,
  sourceType,
  className,
}: FileTypeIconProps) {
  const kind = resolveFileTypeIconKind({ fileName, mimeType, sourceType });
  if (kind === 'spreadsheet') {
    return <FileSpreadsheetIcon className={className} aria-hidden="true" />;
  }
  if (kind === 'text') {
    return <FileTextIcon className={className} aria-hidden="true" />;
  }
  if (kind === 'image') {
    return <FileImageIcon className={className} aria-hidden="true" />;
  }
  if (kind === 'archive') {
    return <FileArchiveIcon className={className} aria-hidden="true" />;
  }
  return <FileIcon className={className} aria-hidden="true" />;
}
