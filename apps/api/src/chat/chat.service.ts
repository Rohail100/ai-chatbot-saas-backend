import { Injectable, Inject, NotFoundException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, QueueEvents } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { eq, and, count, asc, desc, sql } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { conversations, messages, documents } from '@app/database/schema';
import { LlmService as AiLlmService } from '@app/ai';
import {
  RETRIEVAL_QUEUE,
  type RetrievalJobData,
  type RetrievalResult,
  type RetrievalSource,
} from '@app/queue';

export type SseEvent =
  | { event: 'sources'; data: RetrievalSource[] }
  | { event: 'token'; data: { content: string } }
  | { event: 'done'; data: { messageId: string; conversationId: string } }
  | { event: 'error'; data: { message: string } };

const SYSTEM_PROMPT =
  'You are a helpful assistant for an organization. Answer questions using only the provided context. ' +
  'If the context does not contain the answer, say you do not know. Be concise.';

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly ai: AiLlmService,
    private readonly config: ConfigService,
    @InjectQueue(RETRIEVAL_QUEUE) private readonly retrievalQueue: Queue,
  ) {
    this.retrievalEvents = new QueueEvents(RETRIEVAL_QUEUE, {
      connection: { url: config.getOrThrow<string>('REDIS_URL') },
    });
  }

  private readonly retrievalEvents: QueueEvents;

  async create(orgId: string, projectId: string, sessionId?: string) {
    const [conversation] = await this.db
      .insert(conversations)
      .values({
        organization_id: orgId,
        project_id: projectId,
        session_id: sessionId ?? randomUUID(),
      })
      .returning();
    return conversation;
  }

  async findOrCreate(orgId: string, projectId: string, sessionId: string) {
    const existing = await this.db.query.conversations.findFirst({
      where: and(
        eq(conversations.organization_id, orgId),
        eq(conversations.project_id, projectId),
        eq(conversations.session_id, sessionId),
      ),
    });
    if (existing) return existing;
    return this.create(orgId, projectId, sessionId);
  }

  async list(orgId: string, projectId: string, page: number, limit: number) {
    const offset = (page - 1) * limit;
    const where = and(
      eq(conversations.organization_id, orgId),
      eq(conversations.project_id, projectId),
    );

    const [totalResult, items] = await Promise.all([
      this.db.select({ count: count() }).from(conversations).where(where),
      this.db
        .select({
          id: conversations.id,
          session_id: conversations.session_id,
          created_at: conversations.created_at,
          message_count: sql<number>`(select count(*)::int from ${messages} m where m.conversation_id = ${conversations.id})`,
        })
        .from(conversations)
        .where(where)
        .orderBy(desc(conversations.created_at))
        .offset(offset)
        .limit(limit),
    ]);

    const total = totalResult[0]?.count ?? 0;
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async get(orgId: string, projectId: string, conversationId: string) {
    const conversation = await this.requireConversation(
      orgId,
      projectId,
      conversationId,
    );
    const msgs = await this.db.query.messages.findMany({
      where: eq(messages.conversation_id, conversationId),
      orderBy: [asc(messages.created_at), asc(messages.id)],
    });
    return { ...conversation, messages: msgs };
  }

  async messages(orgId: string, projectId: string, conversationId: string) {
    await this.requireConversation(orgId, projectId, conversationId);
    return this.db.query.messages.findMany({
      where: eq(messages.conversation_id, conversationId),
      orderBy: [asc(messages.created_at), asc(messages.id)],
    });
  }

  async remove(orgId: string, projectId: string, conversationId: string) {
    await this.requireConversation(orgId, projectId, conversationId);
    await this.db
      .delete(conversations)
      .where(eq(conversations.id, conversationId));
  }

  async *streamMessage(
    orgId: string,
    projectId: string,
    conversationId: string,
    content: string,
  ): AsyncGenerator<SseEvent> {
    await this.requireConversation(orgId, projectId, conversationId);

    const [ready] = await this.db
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(eq(documents.project_id, projectId), eq(documents.status, 'ready')),
      )
      .limit(1);

    if (!ready) {
      yield {
        event: 'error',
        data: {
          message:
            'This project has no ready documents yet. Add and process at least one document in the Knowledge Base before chatting.',
        },
      };
      return;
    }

    await this.db.insert(messages).values({
      conversation_id: conversationId,
      role: 'user',
      content,
    });

    const [assistant] = await this.db
      .insert(messages)
      .values({
        conversation_id: conversationId,
        role: 'assistant',
        content: '',
      })
      .returning();

    let retrieval: RetrievalResult;
    try {
      const job = await this.retrievalQueue.add(
        'retrieve',
        {
          conversationId,
          messageId: assistant.id,
          query: content,
          organizationId: orgId,
          projectId,
        } satisfies RetrievalJobData,
        { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
      );
      retrieval = (await job.waitUntilFinished(
        this.retrievalEvents,
        60_000,
      )) as RetrievalResult;
    } catch (error) {
      this.logger.error(
        `Retrieval failed for conversation ${conversationId}`,
        error,
      );
      yield { event: 'error', data: { message: 'Could not retrieve context' } };
      return;
    }

    yield { event: 'sources', data: retrieval.sources };

    const history = await this.loadHistory(conversationId, assistant.id);
    const prompt: { role: 'user' | 'assistant' | 'system'; content: string }[] =
      [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'system', content: `Context:\n${retrieval.context}` },
        ...history,
      ];

    let full = '';
    try {
      for await (const delta of await this.ai.streamDeltas(prompt)) {
        full += delta;
        yield { event: 'token', data: { content: delta } };
      }
    } catch (error) {
      this.logger.error(
        `Generation failed for conversation ${conversationId}`,
        error,
      );
      yield {
        event: 'error',
        data: { message: 'Could not generate an answer' },
      };
      return;
    }

    await this.db
      .update(messages)
      .set({
        content: full,
        sources: retrieval.sources as unknown as Record<string, unknown>[],
      })
      .where(eq(messages.id, assistant.id));

    yield { event: 'done', data: { messageId: assistant.id, conversationId } };
  }

  private async loadHistory(
    conversationId: string,
    assistantId: string,
  ): Promise<{ role: 'user' | 'assistant'; content: string }[]> {
    const limit = Number(this.config.get('CHAT_HISTORY_MESSAGES', '10'));
    const rows = await this.db.query.messages.findMany({
      where: eq(messages.conversation_id, conversationId),
      orderBy: [desc(messages.created_at)],
      limit,
    });
    return rows
      .filter((m) => m.id !== assistantId && m.content.length > 0)
      .reverse()
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));
  }

  private async requireConversation(
    orgId: string,
    projectId: string,
    conversationId: string,
  ) {
    const conversation = await this.db.query.conversations.findFirst({
      where: and(
        eq(conversations.id, conversationId),
        eq(conversations.organization_id, orgId),
        eq(conversations.project_id, projectId),
      ),
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }
}
