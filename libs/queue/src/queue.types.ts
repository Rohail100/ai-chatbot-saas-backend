export const INGESTION_QUEUE = 'ingestion';
export const EMBEDDING_QUEUE = 'embedding';
export const RETRIEVAL_QUEUE = 'retrieval';

export interface IngestionJobData {
  documentId: string;
  organizationId: string;
  projectId: string;
  storageKey: string;
  mimeType: string;
}

export interface EmbeddingJobData {
  chunkId: string;
  organizationId: string;
  content: string;
}

export interface RetrievalJobData {
  conversationId: string;
  messageId: string;
  query: string;
  organizationId: string;
  projectId: string;
}
