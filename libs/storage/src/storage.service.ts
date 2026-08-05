import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

@Injectable()
export class StorageService {
  private readonly client: S3Client;
  private readonly bucketName: string;

  constructor(config: ConfigService) {
    this.client = new S3Client({
      endpoint: config.getOrThrow<string>('STORAGE_ENDPOINT'),
      region: config.get<string>('STORAGE_REGION', 'auto'),
      credentials: {
        accessKeyId: config.getOrThrow<string>('STORAGE_ACCESS_KEY_ID'),
        secretAccessKey: config.getOrThrow<string>('STORAGE_SECRET_ACCESS_KEY'),
      },
      forcePathStyle: true,
    });
    this.bucketName = config.getOrThrow<string>('STORAGE_BUCKET_NAME');
  }

  async upload(
    key: string,
    body: Buffer | Uint8Array,
    mimeType: string,
  ): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: body,
        ContentType: mimeType,
      }),
    );
  }

  async download(key: string): Promise<Uint8Array> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );
    return res.Body!.transformToByteArray();
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );
  }

  async getPresignedUrl(
    key: string,
    operation: 'download' | 'upload',
    options: { mimeType?: string; expiresIn?: number } = {},
  ): Promise<string> {
    const expiresIn =
      options.expiresIn ?? (operation === 'upload' ? 900 : 3600);
    const command =
      operation === 'upload'
        ? new PutObjectCommand({
            Bucket: this.bucketName,
            Key: key,
            ContentType: options.mimeType,
          })
        : new GetObjectCommand({
            Bucket: this.bucketName,
            Key: key,
          });
    return getSignedUrl(this.client, command, { expiresIn });
  }

  async objectSize(key: string): Promise<number | null> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucketName,
          Key: key,
        }),
      );
      return res.ContentLength ?? null;
    } catch {
      return null;
    }
  }
}
