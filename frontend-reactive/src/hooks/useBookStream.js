import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { booksStream$, formatStreamUrl } from '../api/books';

/**
 * Reactive hook backed by an RxJS switchMap pipeline:
 * - New stream requests automatically unsubscribe & abort previous in-flight HTTP streams.
 * - Emissions are buffered into ~60fps UI frames via bufferTime(16).
 * - Manual cancellation is handled declaratively via stop$ without imperative refs.
 */
export function useBookStream() {
  const [books, setBooks] = useState([]);
  const [pageStartOffset, setPageStartOffset] = useState(0);
  const [streaming, setStreaming] = useState(true);
  const [streamCancelled, setStreamCancelled] = useState(false);
  const [error, setError] = useState('');
  const [lastStreamUrl, setLastStreamUrl] = useState(
    'GET /books/stream?page=0&size=25&delayMs=25 (NDJSON)'
  );
  const [stats, setStats] = useState({
    received: 0,
    elapsedMs: 0,
    completedTick: 0,
  });

  const subjects = useMemo(
    () => ({
      request$: new Subject(),
      stop$: new Subject(),
    }),
    []
  );

  useEffect(() => {
    const { request$, stop$ } = subjects;

    const subscription = request$
      .pipe(
        switchMap((req) => {
          if (req.idle) {
            setStreaming(false);
            setStreamCancelled(false);
            setBooks([]);
            setPageStartOffset(0);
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

          const streamParams = {
            title,
            author,
            genre,
            page: customOffset == null && size > 0 ? page : undefined,
            offset: customOffset != null ? customOffset : undefined,
            size: size > 0 ? size : undefined,
            delayMs,
          };

          setLastStreamUrl(`GET ${formatStreamUrl(streamParams)} (NDJSON)`);
          setStreaming(true);
          setStreamCancelled(false);
          setError('');
          if (!append) {
            setBooks([]);
            setPageStartOffset(effectiveOffset);
          }
          setStats((prev) => ({ ...prev, received: 0, elapsedMs: 0 }));

          let receivedCount = 0;

          const batch$ = booksStream$(streamParams).pipe(
            bufferTime(16),
            filter((batch) => batch.length > 0),
            map((batch) => {
              receivedCount += batch.length;
              return {
                type: 'batch',
                batch,
                append,
                received: receivedCount,
                elapsedMs: Math.round(performance.now() - startedAt),
              };
            }),
            endWith({
              type: 'complete',
              getReceived: () => receivedCount,
              getElapsed: () => Math.round(performance.now() - startedAt),
            }),
            catchError((err) =>
              of({
                type: 'error',
                error: err,
                elapsedMs: Math.round(performance.now() - startedAt),
              })
            )
          );

          const cancel$ = stop$.pipe(
            take(1),
            map(() => ({
              type: 'cancelled',
              elapsedMs: Math.round(performance.now() - startedAt),
            }))
          );

          return merge(batch$, cancel$).pipe(
            takeWhile((event) => event.type === 'batch', true)
          );
        })
      )
      .subscribe((event) => {
        if (event.type === 'batch') {
          setBooks((prev) => {
            if (!event.append && event.received <= event.batch.length) {
              return event.batch;
            }
            const seen = new Set(prev.map((b) => b.id));
            const fresh = event.batch.filter((b) => !seen.has(b.id));
            return fresh.length > 0 ? [...prev, ...fresh] : prev;
          });
          setStats((prev) => ({
            ...prev,
            received: event.received,
            elapsedMs: event.elapsedMs,
          }));
        } else if (event.type === 'complete') {
          setStreaming(false);
          setStats((prev) => ({
            received: event.getReceived(),
            elapsedMs: event.getElapsed(),
            completedTick: prev.completedTick + 1,
          }));
        } else if (event.type === 'cancelled') {
          setStreaming(false);
          setStreamCancelled(true);
          setStats((prev) => ({ ...prev, elapsedMs: event.elapsedMs }));
        } else if (event.type === 'error') {
          setStreaming(false);
          setError(
            `Could not stream books (${event.error.message}). Make sure the Spring Boot backend is running on port 8080.`
          );
        }
      });

    return () => subscription.unsubscribe();
  }, [subjects]);

  const startStream = useCallback(
    (params) => subjects.request$.next(params),
    [subjects]
  );

  const stopStream = useCallback(() => subjects.stop$.next(), [subjects]);

  const resetStreamIdle = useCallback(
    () => subjects.request$.next({ idle: true }),
    [subjects]
  );

  const clearStreamError = useCallback(() => setError(''), []);

  return {
    books,
    pageStartOffset,
    streaming,
    streamCancelled,
    streamError: error,
    lastStreamUrl,
    stats,
    startStream,
    stopStream,
    resetStreamIdle,
    clearStreamError,
  };
}
