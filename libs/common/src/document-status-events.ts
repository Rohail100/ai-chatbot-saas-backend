export const DOCUMENT_STATUS_CHANNEL = 'document:status';

export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed';

export interface DocumentStatusUpdate {
  documentId: string;
  status: DocumentStatus;
  chunkCount?: number;
}
