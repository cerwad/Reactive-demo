const BASE_URL = '/books';

async function parseError(response) {
  let detail = '';
  try {
    const body = await response.json();
    detail = body.message || body.error || '';
  } catch {
    // Ignore non-JSON error bodies
  }
  const suffix = detail ? `: ${detail}` : '';
  return new Error(`HTTP ${response.status} (${response.statusText})${suffix}`);
}

async function handleResponse(response) {
  if (!response.ok) {
    throw await parseError(response);
  }
  if (response.status === 204) {
    return null;
  }
  return response.json();
}

export function buildBooksUrl({
  title = '',
  author = '',
  genre = '',
  page,
  size,
  offset,
} = {}) {
  const params = new URLSearchParams();
  if (title.trim()) params.set('title', title.trim());
  if (author.trim()) params.set('author', author.trim());
  if (genre.trim()) params.set('genre', genre.trim());
  if (offset != null && offset > 0) {
    params.set('offset', String(offset));
  } else if (page != null && page >= 0 && size != null && size > 0) {
    params.set('page', String(page));
  }
  if (size != null && size > 0) {
    params.set('size', String(size));
  }
  const qs = params.toString();
  return qs ? `${BASE_URL}?${qs}` : BASE_URL;
}

export function buildBooksStreamUrl({
  title = '',
  author = '',
  genre = '',
  page,
  size,
  offset,
  delayMs = 0,
} = {}) {
  const params = new URLSearchParams();
  if (title.trim()) params.set('title', title.trim());
  if (author.trim()) params.set('author', author.trim());
  if (genre.trim()) params.set('genre', genre.trim());
  if (offset != null && offset > 0) {
    params.set('offset', String(offset));
  } else if (page != null && page >= 0 && size != null && size > 0) {
    params.set('page', String(page));
  }
  if (size != null && size > 0) {
    params.set('size', String(size));
  }
  if (delayMs != null && delayMs > 0) {
    params.set('delayMs', String(delayMs));
  }
  const qs = params.toString();
  return qs ? `${BASE_URL}/stream?${qs}` : `${BASE_URL}/stream`;
}

export function buildBooksCountUrl({ title = '', author = '', genre = '' } = {}) {
  const params = new URLSearchParams();
  if (title.trim()) params.set('title', title.trim());
  if (author.trim()) params.set('author', author.trim());
  if (genre.trim()) params.set('genre', genre.trim());
  const qs = params.toString();
  return qs ? `${BASE_URL}/count?${qs}` : `${BASE_URL}/count`;
}

export async function streamBooks({
  title = '',
  author = '',
  genre = '',
  page,
  size,
  offset,
  delayMs = 0,
  signal,
  onBatch,
} = {}) {
  const url = buildBooksStreamUrl({
    title,
    author,
    genre,
    page,
    size,
    offset,
    delayMs,
  });

  const response = await fetch(url, {
    headers: { Accept: 'application/x-ndjson' },
    signal,
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  if (!response.body) {
    const fallbackText = await response.text();
    const items = fallbackText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    if (items.length > 0 && onBatch) {
      onBatch(items, items.length);
    }
    return { received: items.length, url };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let received = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      const batch = [];
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) {
          batch.push(JSON.parse(trimmed));
        }
      }

      if (batch.length > 0) {
        received += batch.length;
        if (onBatch) {
          onBatch(batch, received);
        }
      }
    }

    buffer += decoder.decode();
    const trailing = buffer.trim();
    if (trailing) {
      const item = JSON.parse(trailing);
      received += 1;
      if (onBatch) {
        onBatch([item], received);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return { received, url };
}

export async function fetchBooksCount(filters = {}, { signal } = {}) {
  const url = buildBooksCountUrl(filters);
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
  });
  const data = await handleResponse(response);
  return typeof data?.count === 'number' ? data.count : 0;
}

export async function fetchGenres({ signal } = {}) {
  const response = await fetch(`${BASE_URL}/genres`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  return handleResponse(response);
}

export async function fetchBooks(filters = {}) {
  const url = buildBooksUrl(filters);
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  return handleResponse(response);
}

export async function fetchBookById(id, { signal } = {}) {
  const response = await fetch(`${BASE_URL}/${encodeURIComponent(id)}`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  return handleResponse(response);
}

export async function createBook(book) {
  const response = await fetch(BASE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(book),
  });
  return handleResponse(response);
}

export async function updateBook(id, book) {
  const response = await fetch(`${BASE_URL}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(book),
  });
  return handleResponse(response);
}

export async function deleteBook(id) {
  const response = await fetch(`${BASE_URL}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleResponse(response);
}
