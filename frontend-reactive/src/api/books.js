import ky from 'ky';
import readNDJSONStream from 'ndjson-readablestream';
import { Observable } from 'rxjs';

const BASE_URL = '/books';

const api = ky.create({
  retry: 0,
  timeout: false, // Allow long-running NDJSON streams (e.g. 205 books @ 120ms/book)
});

function buildFilterParams({ title = '', author = '', genre = '' } = {}) {
  const params = {};
  if (title.trim()) params.title = title.trim();
  if (author.trim()) params.author = author.trim();
  if (genre.trim()) params.genre = genre.trim();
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
} = {}) {
  const params = buildFilterParams({ title, author, genre });
  if (offset != null && offset > 0) {
    params.offset = String(offset);
  } else if (page != null && page >= 0 && size != null && size > 0) {
    params.page = String(page);
  }
  if (size != null && size > 0) {
    params.size = String(size);
  }
  if (delayMs != null && delayMs > 0) {
    params.delayMs = String(delayMs);
  }
  return params;
}

export function formatStreamUrl(params) {
  const qs = new URLSearchParams(buildStreamParams(params)).toString();
  return qs ? `/books/stream?${qs}` : '/books/stream';
}

export async function formatApiError(err) {
  if (err?.response) {
    let detail = '';
    try {
      const body = await err.response.clone().json();
      detail = body?.message || body?.error || '';
    } catch {
      // Non-JSON error body
    }
    const suffix = detail ? `: ${detail}` : '';
    return `HTTP ${err.response.status} (${err.response.statusText})${suffix}`;
  }
  return err?.message || 'Unknown network error';
}

/**
 * Cold RxJS Observable wrapping the Spring WebFlux NDJSON stream.
 * Unsubscribing (via switchMap, takeWhile, or unmount) automatically aborts the HTTP stream.
 */
export function booksStream$(params = {}) {
  const searchParams = buildStreamParams(params);

  return new Observable((subscriber) => {
    const controller = new AbortController();

    (async () => {
      try {
        const response = await api.get(`${BASE_URL}/stream`, {
          searchParams,
          headers: { Accept: 'application/x-ndjson' },
          signal: controller.signal,
        });

        for await (const book of readNDJSONStream(response.body)) {
          subscriber.next(book);
        }
        subscriber.complete();
      } catch (err) {
        if (err?.name !== 'AbortError' && !controller.signal.aborted) {
          const message = await formatApiError(err);
          subscriber.error(new Error(message));
        }
      }
    })();

    return () => controller.abort();
  });
}

export const fetchBooksCount = async (filters = {}, { signal } = {}) => {
  const data = await api
    .get(`${BASE_URL}/count`, { searchParams: buildFilterParams(filters), signal })
    .json();
  return typeof data?.count === 'number' ? data.count : 0;
};

export const fetchGenres = ({ signal } = {}) =>
  api.get(`${BASE_URL}/genres`, { signal }).json();

export const fetchBookById = (id, { signal } = {}) =>
  api.get(`${BASE_URL}/${encodeURIComponent(id)}`, { signal }).json();

export const createBook = (book) => api.post(BASE_URL, { json: book }).json();

export const updateBook = (id, book) =>
  api.put(`${BASE_URL}/${encodeURIComponent(id)}`, { json: book }).json();

export const deleteBook = (id) =>
  api.delete(`${BASE_URL}/${encodeURIComponent(id)}`);
