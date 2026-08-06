import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

export const pubSubChannel = (namespace: string, id: string) =>
  `${namespace}:${id}`;

type MessageHandler = (data: unknown) => void;

@Injectable()
export class RedisPubSubService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisPubSubService.name);
  private readonly publisher: Redis;
  private readonly subscriber: Redis;
  private readonly handlers = new Map<string, Set<MessageHandler>>();

  constructor(config: ConfigService) {
    const url = config.getOrThrow<string>('REDIS_URL');
    this.publisher = new Redis(url);
    this.subscriber = new Redis(url);
    this.publisher.on('error', (err) =>
      this.logger.error(`Redis publisher error: ${err.message}`),
    );
    this.subscriber.on('error', (err) =>
      this.logger.error(`Redis subscriber error: ${err.message}`),
    );
    this.subscriber.on('message', (channel, message) => {
      const handlers = this.handlers.get(channel);
      if (!handlers) return;
      let data: unknown = message;
      try {
        data = JSON.parse(message);
      } catch {
        /* not JSON — pass the raw string through */
      }
      for (const handler of [...handlers]) handler(data);
    });
  }

  async publish(channel: string, message: unknown): Promise<void> {
    await this.publisher.publish(channel, JSON.stringify(message));
  }

  subscribe<T = unknown>(
    channel: string,
    handler: (data: T) => void,
  ): () => void {
    let handlers = this.handlers.get(channel);
    if (!handlers) {
      handlers = new Set<MessageHandler>();
      this.handlers.set(channel, handlers);
    }
    handlers.add(handler as MessageHandler);
    if (handlers.size === 1) {
      void this.subscriber.subscribe(channel);
    }
    return () => {
      const set = this.handlers.get(channel);
      if (!set) return;
      set.delete(handler as MessageHandler);
      if (set.size === 0) {
        this.handlers.delete(channel);
        void this.subscriber.unsubscribe(channel);
      }
    };
  }

  onModuleDestroy(): void {
    this.publisher.disconnect();
    this.subscriber.disconnect();
  }
}
