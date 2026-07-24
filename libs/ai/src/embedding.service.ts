import { Injectable, Logger } from '@nestjs/common';

const MODEL = 'onnx-community/all-MiniLM-L6-v2-ONNX';

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private extractor: any = null;

  private async getExtractor(): Promise<any> {
    if (!this.extractor) {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.cacheDir = './.cache/huggingface';
      this.logger.log(`Loading embedding model: ${MODEL}`);
      this.extractor = await pipeline('feature-extraction', MODEL, {
        dtype: 'q8',
      });
      this.logger.log('Embedding model loaded');
    }
    return this.extractor;
  }

  async generateEmbedding(text: string): Promise<number[]> {
    const extractor = await this.getExtractor();
    const result = await extractor(text, { pooling: 'mean', normalize: true });
    return Array.from(result.data as Float32Array);
  }

  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    const extractor = await this.getExtractor();
    const result = await extractor(texts, { pooling: 'mean', normalize: true });
    const data = result.data as Float32Array;
    const dims = result.dims as number[];
    const stride = dims[1];
    const embeddings: number[][] = [];
    for (let i = 0; i < dims[0]; i++) {
      embeddings.push(Array.from(data.subarray(i * stride, (i + 1) * stride)));
    }
    return embeddings;
  }
}
