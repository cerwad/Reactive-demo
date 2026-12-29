import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  Book,
  BookCountResponse,
  BookFilters,
  BookPayload,
  StreamParams,
} from '../models/book.model';

const BASE_URL = '/books';

export function buildFilterParams({
  title = '',
  author = '',
  genre = '',
}: BookFilters = {}): Record<string, string> {
  const params: Record<string, string> = {};
  if (title.trim()) params['title'] = title.trim();
  if (author.trim()) params['author'] = author.trim();
  if (genre.trim()) params['genre'] = genre.trim();
  return params;
}

export function buildStreamParams({
  title = '',
  author = '',
  genre = '',
  page,
  size,
  offset,
  delayMs = 0,
}: StreamParams = {}): Record<string, string> {
  const params = buildFilterParams({ title, author, genre });
  if (offset != null && offset > 0) {
    params['offset'] = String(offset);
  } else if (page != null && page >= 0 && size != null && size > 0) {
    params['page'] = String(page);
  }
  if (size != null && size > 0) {
    params['size'] = String(size);
  }
  if (delayMs != null && delayMs > 0) {
    params['delayMs'] = String(delayMs);
  }
  return params;
}

export function formatStreamUrl(params: StreamParams = {}): string {
  const qs = new URLSearchParams(buildStreamParams(params)).toString();
  return qs ? `${BASE_URL}/stream?${qs}` : `${BASE_URL}/stream`;
}

export function formatApiError(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return err.message || 'Unknown network error';
    }
    let detail = '';
    if (err.error && typeof err.error === 'object') {
      const body = err.error as Record<string, unknown>;
      detail = String(body['message'] || body['error'] || '');
    } else if (typeof err.error === 'string') {
      try {
        const parsed = JSON.parse(err.error) as Record<string, unknown>;
        detail = String(parsed['message'] || parsed['error'] || '');
      } catch {
        // Non-JSON error body
      }
    }
    const suffix = detail ? `: ${detail}` : '';
    return `HTTP ${err.status} (${err.statusText || 'Error'})${suffix}`;
  }
  if (err instanceof Error) {
    return err.message || 'Unknown network error';
  }
  return 'Unknown network error';
}

async function parseFetchError(response: Response): Promise<Error> {
  let detail = '';
  try {
    const body = (await response.json()) as Record<string, unknown>;
    detail = String(body['message'] || body['error'] || '');
  } catch {
    // Non-JSON error body
  }
  const suffix = detail ? `: ${detail}` : '';
  return new Error(`HTTP ${response.status} (${response.statusText})${suffix}`);
}

@Injectable({ providedIn: 'root' })
export class BooksApiService {
  private readonly http = inject(HttpClient);

  /**
   * Cold RxJS Observable wrapping the Spring WebFlux NDJSON stream.
   * Unsubscribing (via switchMap, takeWhile, or component teardown) immediately aborts the HTTP stream.
   */
  booksStream$(params: StreamParams = {}): Observable<Book> {
    const url = formatStreamUrl(params);

    return new Observable<Book>((subscriber) => {
      const controller = new AbortController();

      (async () => {
        try {
          const response = await fetch(url, {
            headers: { Accept: 'application/x-ndjson' },
            signal: controller.signal,
          });

          if (!response.ok) {
            throw await parseFetchError(response);
          }

          if (!response.body) {
            const fallbackText = await response.text();
            for (const line of fallbackText.split('\n')) {
              const trimmed = line.trim();
              if (trimmed) {
                subscriber.next(JSON.parse(trimmed) as Book);
              }
            }
            subscriber.complete();
            return;
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() ?? '';

              for (const line of lines) {
                const trimmed = line.trim();
                if (trimmed) {
                  subscriber.next(JSON.parse(trimmed) as Book);
                }
              }
            }

            buffer += decoder.decode();
            const trailing = buffer.trim();
            if (trailing) {
              subscriber.next(JSON.parse(trailing) as Book);
            }

            subscriber.complete();
          } finally {
            reader.releaseLock();
          }
        } catch (err: unknown) {
          const isAbort =
            controller.signal.aborted ||
            (err instanceof DOMException && err.name === 'AbortError') ||
            (err instanceof Error && err.name === 'AbortError');
          if (!isAbort) {
            subscriber.error(
              err instanceof Error ? err : new Error('Unknown network error')
            );
          }
        }
      })();

      return () => controller.abort();
    });
  }

  fetchBooksCount$(filters: BookFilters = {}): Observable<number> {
    return this.http
      .get<BookCountResponse>(`${BASE_URL}/count`, {
        params: buildFilterParams(filters),
      })
      .pipe(map((data) => (typeof data?.count === 'number' ? data.count : 0)));
  }

  fetchGenres$(): Observable<string[]> {
    return this.http.get<string[]>(`${BASE_URL}/genres`);
  }

  fetchBookById$(id: string | number): Observable<Book> {
    return this.http.get<Book>(`${BASE_URL}/${encodeURIComponent(String(id))}`);
  }

  createBook$(book: BookPayload): Observable<Book> {
    return this.http.post<Book>(BASE_URL, book);
  }

  updateBook$(id: number, book: BookPayload): Observable<Book> {
    return this.http.put<Book>(
      `${BASE_URL}/${encodeURIComponent(String(id))}`,
      book
    );
  }

  deleteBook$(id: number): Observable<void> {
    return this.http.delete<void>(
      `${BASE_URL}/${encodeURIComponent(String(id))}`
    );
  }
}
