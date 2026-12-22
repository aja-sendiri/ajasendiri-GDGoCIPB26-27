export interface FileContextRecord {
  readonly id: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly extractedText: string;
  readonly summary: string | null;
  readonly createdAt: string;
}

export interface FileContextRepository {
  listByUser(userId: string, limit: number): Promise<FileContextRecord[]>;
  findById(id: string, userId: string): Promise<FileContextRecord | null>;
}
