const BASE_URL = '/books';

async function handleResponse(response) {
  if (!response.ok) {
    let detail = '';
    try {
      const body = await response.json();
      detail = body.message || body.error || '';
    } catch {
      // Ignore non-JSON error bodies
    }
    const suffix = detail ? `: ${detail}` : '';
    throw new Error(`HTTP ${response.status} (${response.statusText})${suffix}`);
  }
  if (response.status === 204) {
    return null;
  }
  return response.json();
}

export function buildBooksUrl({ title = '', author = '', genre = '' } = {}) {
  const params = new URLSearchParams();
  if (title.trim()) params.set('title', title.trim());
  if (author.trim()) params.set('author', author.trim());
  if (genre.trim()) params.set('genre', genre.trim());
  const qs = params.toString();
  return qs ? `${BASE_URL}?${qs}` : BASE_URL;
}

export async function fetchBooks(filters = {}) {
  const url = buildBooksUrl(filters);
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  return handleResponse(response);
}

export async function fetchBookById(id) {
  const response = await fetch(`${BASE_URL}/${encodeURIComponent(id)}`, {
    headers: { Accept: 'application/json' },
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
