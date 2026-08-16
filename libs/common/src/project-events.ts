export const PROJECT_CHANNEL = 'project';

export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed';

export interface DocumentStatusUpdate {
  documentId: string;
  status: DocumentStatus;
  chunkCount?: number;
  readyDocumentCount?: number;
}

export type ProjectEvent =
  | { event: 'document-status'; data: DocumentStatusUpdate }
  | { event: 'ready-doc-count'; data: { count: number } };
