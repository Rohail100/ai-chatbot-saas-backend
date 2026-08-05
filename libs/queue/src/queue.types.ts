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
  documentId: string;
  organizationId: string;
}

export interface RetrievalJobData {
  conversationId: string;
  messageId: string;
  query: string;
  organizationId: string;
  projectId: string;
}

export interface RetrievalSource {
  content: string;
  filename: string;
}

export interface RetrievalResult {
  context: string;
  sources: RetrievalSource[];
}
