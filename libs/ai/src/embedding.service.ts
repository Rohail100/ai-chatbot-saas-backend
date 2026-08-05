import { Injectable, Logger } from '@nestjs/common';

const MODEL = 'onnx-community/all-MiniLM-L6-v2-ONNX';

interface EmbeddingResult {
  data: Float32Array;
  dims: number[];
}

type FeatureExtractor = (
  input: string | string[],
  options?: { pooling?: string; normalize?: boolean },
) => Promise<EmbeddingResult>;

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private extractorPromise: Promise<FeatureExtractor> | null = null;

  private getExtractor(): Promise<FeatureExtractor> {
    if (!this.extractorPromise) {
      this.extractorPromise = this.loadExtractor().catch((err) => {
        this.extractorPromise = null;
        throw err;
      });
    }
    return this.extractorPromise;
  }

  private async loadExtractor(): Promise<FeatureExtractor> {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.cacheDir = './.cache/huggingface';
    this.logger.log(`Loading embedding model: ${MODEL}`);
    const extractor = (await pipeline('feature-extraction', MODEL, {
      dtype: 'fp16',
    })) as FeatureExtractor;
    this.logger.log('Embedding model loaded');
    return extractor;
  }

  async generateEmbedding(text: string): Promise<number[]> {
    const extractor = await this.getExtractor();
    const result = await extractor(text, { pooling: 'mean', normalize: true });
    return Array.from(result.data);
  }

  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    const extractor = await this.getExtractor();
    const result = await extractor(texts, { pooling: 'mean', normalize: true });
    const dims = result.dims;
    const stride = dims[1];
    const embeddings: number[][] = [];
    for (let i = 0; i < dims[0]; i++) {
      embeddings.push(
        Array.from(result.data.subarray(i * stride, (i + 1) * stride)),
      );
    }
    return embeddings;
  }
}
