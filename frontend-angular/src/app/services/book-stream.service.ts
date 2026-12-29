import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Subject,
  bufferTime,
  catchError,
  endWith,
  filter,
  map,
  merge,
  of,
  switchMap,
  take,
  takeWhile,
} from 'rxjs';
import { Book, StreamParams } from '../models/book.model';
import { BooksApiService, formatStreamUrl } from './books-api.service';

export interface StartStreamOptions {
  title?: string;
  author?: string;
  genre?: string;
  page?: number;
  size?: number;
  delayMs?: number;
  append?: boolean;
  customOffset?: number | null;
}

type StreamCommand =
  | { idle: true }
  | ({ idle?: false } & StartStreamOptions);

type StreamEvent =
  | {
      type: 'batch';
      batch: Book[];
      append: boolean;
      received: number;
      elapsedMs: number;
    }
  | {
      type: 'complete';
      getReceived: () => number;
      getElapsed: () => number;
    }
  | {
      type: 'cancelled';
      elapsedMs: number;
    }
  | {
      type: 'error';
      error: Error;
      elapsedMs: number;
    };

/**
 * Reactive NDJSON stream state service backed by Angular Signals + an RxJS switchMap pipeline:
 * - New stream requests automatically unsubscribe & abort previous in-flight HTTP streams.
 * - Emissions are buffered into ~60fps UI frames via bufferTime(16).
 * - Manual cancellation is handled declaratively via stop$.
 */
@Injectable()
export class BookStreamService {
  private readonly api = inject(BooksApiService);

  private readonly request$ = new Subject<StreamCommand>();
  private readonly stop$ = new Subject<void>();

  readonly books = signal<Book[]>([]);
  readonly pageStartOffset = signal<number>(0);
  readonly streaming = signal<boolean>(true);
  readonly streamCancelled = signal<boolean>(false);
  readonly streamError = signal<string>('');
  readonly lastStreamUrl = signal<string>(
    'GET /books/stream?page=0&size=25&delayMs=25 (NDJSON)'
  );
  readonly stats = signal<{
    received: number;
    elapsedMs: number;
    completedTick: number;
  }>({
    received: 0,
    elapsedMs: 0,
    completedTick: 0,
  });

  constructor() {
    this.request$
      .pipe(
        switchMap((req) => {
          if ('idle' in req && req.idle) {
            this.streaming.set(false);
            this.streamCancelled.set(false);
            this.books.set([]);
            this.pageStartOffset.set(0);
            return EMPTY;
          }

          const startedAt = performance.now();
          const {
            title = '',
            author = '',
            genre = '',
            page = 0,
            size = 25,
            delayMs = 25,
            append = false,
            customOffset = null,
          } = req;

          const effectiveOffset =
            customOffset != null ? customOffset : size > 0 ? page * size : 0;

          const streamParams: StreamParams = {
            title,
            author,
            genre,
            page: customOffset == null && size > 0 ? page : undefined,
            offset: customOffset != null ? customOffset : undefined,
            size: size > 0 ? size : undefined,
            delayMs,
          };

          this.lastStreamUrl.set(`GET ${formatStreamUrl(streamParams)} (NDJSON)`);
          this.streaming.set(true);
          this.streamCancelled.set(false);
          this.streamError.set('');
          if (!append) {
            this.books.set([]);
            this.pageStartOffset.set(effectiveOffset);
          }
          this.stats.update((prev) => ({ ...prev, received: 0, elapsedMs: 0 }));

          let receivedCount = 0;

          const batch$ = this.api.booksStream$(streamParams).pipe(
            bufferTime(16),
            filter((batch) => batch.length > 0),
            map(
              (batch): StreamEvent => {
                receivedCount += batch.length;
                return {
                  type: 'batch',
                  batch,
                  append,
                  received: receivedCount,
                  elapsedMs: Math.round(performance.now() - startedAt),
                };
              }
            ),
            endWith<StreamEvent>({
              type: 'complete',
              getReceived: () => receivedCount,
              getElapsed: () => Math.round(performance.now() - startedAt),
            }),
            catchError((err: unknown) =>
              of<StreamEvent>({
                type: 'error',
                error: err instanceof Error ? err : new Error(String(err)),
                elapsedMs: Math.round(performance.now() - startedAt),
              })
            )
          );

          const cancel$ = this.stop$.pipe(
            take(1),
            map(
              (): StreamEvent => ({
                type: 'cancelled',
                elapsedMs: Math.round(performance.now() - startedAt),
              })
            )
          );

          return merge(batch$, cancel$).pipe(
            takeWhile((event) => event.type === 'batch', true)
          );
        }),
        takeUntilDestroyed()
      )
      .subscribe((event) => {
        if (event.type === 'batch') {
          this.books.update((prev) => {
            if (!event.append && event.received <= event.batch.length) {
              return event.batch;
            }
            const seen = new Set(prev.map((b) => b.id));
            const fresh = event.batch.filter((b) => !seen.has(b.id));
            return fresh.length > 0 ? [...prev, ...fresh] : prev;
          });
          this.stats.update((prev) => ({
            ...prev,
            received: event.received,
            elapsedMs: event.elapsedMs,
          }));
        } else if (event.type === 'complete') {
          this.streaming.set(false);
          this.stats.update((prev) => ({
            received: event.getReceived(),
            elapsedMs: event.getElapsed(),
            completedTick: prev.completedTick + 1,
          }));
        } else if (event.type === 'cancelled') {
          this.streaming.set(false);
          this.streamCancelled.set(true);
          this.stats.update((prev) => ({
            ...prev,
            elapsedMs: event.elapsedMs,
          }));
        } else if (event.type === 'error') {
          this.streaming.set(false);
          this.streamError.set(
            `Could not stream books (${event.error.message}). Make sure the Spring Boot backend is running on port 8080.`
          );
        }
      });
  }

  startStream(options: StartStreamOptions): void {
    this.request$.next(options);
  }

  stopStream(): void {
    this.stop$.next();
  }

  resetStreamIdle(): void {
    this.request$.next({ idle: true });
  }

  clearStreamError(): void {
    this.streamError.set('');
  }
}
