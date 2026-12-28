import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildBooksStreamUrl,
  createBook,
  deleteBook,
  fetchBookById,
  fetchBooksCount,
  fetchGenres,
  streamBooks,
  updateBook,
} from './api/books';

const EMPTY_FORM = {
  title: '',
  author: '',
  genre: '',
  publishedDate: '',
};

const PAGE_SIZE_OPTIONS = [
  { value: 10, label: '10 / stream page' },
  { value: 25, label: '25 / stream page' },
  { value: 50, label: '50 / stream page' },
  { value: 100, label: '100 / stream page' },
  { value: 0, label: 'All (stream entire catalog)' },
];

const DELAY_OPTIONS = [
  { value: 0, label: '0 ms (Max speed)' },
  { value: 15, label: '15 ms / book' },
  { value: 25, label: '25 ms / book' },
  { value: 60, label: '60 ms / book' },
  { value: 120, label: '120 ms / book' },
];

function buildPageNumbers(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const pages = [0];
  const start = Math.max(1, currentPage - 1);
  const end = Math.min(totalPages - 2, currentPage + 1);

  if (start > 1) {
    pages.push('ellipsis-start');
  }
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 2) {
    pages.push('ellipsis-end');
  }
  pages.push(totalPages - 1);
  return pages;
}

export default function App() {
  const [books, setBooks] = useState([]);
  const [totalCount, setTotalCount] = useState(null);
  const [allGenres, setAllGenres] = useState([]);
  const [streaming, setStreaming] = useState(true);
  const [streamCancelled, setStreamCancelled] = useState(false);
  const [streamStats, setStreamStats] = useState({
    received: 0,
    expected: null,
    elapsedMs: 0,
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [lastRequest, setLastRequest] = useState('GET /books/stream?page=0&size=25&delayMs=25');

  // Search & filter state
  const [searchMode, setSearchMode] = useState('title'); // 'title' | 'author' | 'id'
  const [searchQuery, setSearchQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState('');

  // Reactive stream & pagination state
  const [pageSize, setPageSize] = useState(25); // 0 = stream all
  const [currentPage, setCurrentPage] = useState(0);
  const [pageStartOffset, setPageStartOffset] = useState(0);
  const [delayMs, setDelayMs] = useState(25);

  // Form state (create or edit)
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);

  // Concurrency & cancellation refs
  const abortRef = useRef(null);
  const userStoppedRef = useRef(false);
  const requestIdRef = useRef(0);

  const refreshGenres = useCallback(async () => {
    try {
      const genres = await fetchGenres();
      if (Array.isArray(genres)) {
        setAllGenres(genres);
      }
    } catch {
      // Non-fatal; table genres will still populate suggestions
    }
  }, []);

  const loadBooks = useCallback(
    async ({
      mode,
      query,
      genre,
      page = 0,
      size = 25,
      delay = 25,
      append = false,
      customOffset = null,
    } = {}) => {
      // Abort any previous in-flight stream
      userStoppedRef.current = false;
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      requestIdRef.current += 1;
      const reqId = requestIdRef.current;
      const startedAt = performance.now();

      setStreaming(true);
      setStreamCancelled(false);
      setError('');

      const trimmedQuery = (query ?? '').trim();
      const trimmedGenre = (genre ?? '').trim();

      try {
        if (mode === 'id' && trimmedQuery) {
          setLastRequest(`GET /books/${trimmedQuery}`);
          setBooks([]);
          setPageStartOffset(0);
          setStreamStats({ received: 0, expected: 1, elapsedMs: 0 });

          const book = await fetchBookById(trimmedQuery, {
            signal: controller.signal,
          });
          if (requestIdRef.current !== reqId) return;

          const items = book ? [book] : [];
          setBooks(items);
          setTotalCount(items.length);
          setStreamStats({
            received: items.length,
            expected: items.length,
            elapsedMs: Math.round(performance.now() - startedAt),
          });
          return;
        }

        const filters = {
          title: mode === 'title' ? trimmedQuery : '',
          author: mode === 'author' ? trimmedQuery : '',
          genre: trimmedGenre,
        };

        const effectiveOffset =
          customOffset != null ? customOffset : size > 0 ? page * size : 0;

        const streamParams = {
          ...filters,
          page: customOffset == null && size > 0 ? page : undefined,
          offset: customOffset != null ? customOffset : undefined,
          size: size > 0 ? size : undefined,
          delayMs: delay,
        };

        const streamUrl = buildBooksStreamUrl(streamParams);
        setLastRequest(`GET ${streamUrl} (NDJSON)`);

        if (!append) {
          setBooks([]);
          setPageStartOffset(effectiveOffset);
        }
        setStreamStats({
          received: 0,
          expected: size > 0 ? size : null,
          elapsedMs: 0,
        });

        // Kick off reactive count in parallel with the NDJSON book stream
        const countPromise = fetchBooksCount(filters, {
          signal: controller.signal,
        }).then((cnt) => {
          if (requestIdRef.current === reqId) {
            setTotalCount(cnt);
            const remainingFromOffset = Math.max(0, cnt - effectiveOffset);
            const expectedItems =
              size > 0 ? Math.min(size, remainingFromOffset) : remainingFromOffset;
            setStreamStats((prev) => ({ ...prev, expected: expectedItems }));
          }
          return cnt;
        });

        const { received } = await streamBooks({
          ...streamParams,
          signal: controller.signal,
          onBatch: (batch, receivedSoFar) => {
            if (requestIdRef.current !== reqId) return;
            setBooks((prev) => {
              if (!append && receivedSoFar <= batch.length) {
                return batch;
              }
              const existingIds = new Set(prev.map((b) => b.id));
              const fresh = batch.filter((b) => !existingIds.has(b.id));
              return fresh.length > 0 ? [...prev, ...fresh] : prev;
            });
            setStreamStats((prev) => ({
              ...prev,
              received: receivedSoFar,
              elapsedMs: Math.round(performance.now() - startedAt),
            }));
          },
        });

        const finalCount = await countPromise;
        if (requestIdRef.current !== reqId) return;

        // If a page beyond the last page was requested (e.g. after deleting last item on page), step back
        if (!append && size > 0 && page > 0 && received === 0 && finalCount > 0) {
          const lastValidPage = Math.max(0, Math.ceil(finalCount / size) - 1);
          setCurrentPage(lastValidPage);
          await loadBooks({
            mode,
            query,
            genre,
            page: lastValidPage,
            size,
            delay,
          });
          return;
        }

        setStreamStats((prev) => ({
          ...prev,
          received,
          elapsedMs: Math.round(performance.now() - startedAt),
        }));
      } catch (err) {
        if (err.name === 'AbortError') {
          if (requestIdRef.current === reqId && userStoppedRef.current) {
            setStreamCancelled(true);
            setStreamStats((prev) => ({
              ...prev,
              elapsedMs: Math.round(performance.now() - startedAt),
            }));
          }
          return;
        }
        if (requestIdRef.current !== reqId) return;

        if (mode === 'id' && String(err.message).includes('404')) {
          setBooks([]);
          setTotalCount(0);
          setError(`No book found with ID ${trimmedQuery}.`);
        } else {
          setError(
            `Could not stream books (${err.message}). Make sure the Spring Boot backend is running on port 8080.`
          );
        }
      } finally {
        if (requestIdRef.current === reqId) {
          setStreaming(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    refreshGenres();
    loadBooks({
      mode: 'title',
      query: '',
      genre: '',
      page: 0,
      size: 25,
      delay: 25,
    });
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [loadBooks, refreshGenres]);

  const knownGenres = useMemo(() => {
    const merged = new Set(allGenres);
    books.forEach((b) => {
      if (b.genre) merged.add(b.genre);
    });
    return Array.from(merged).sort();
  }, [allGenres, books]);

  const isSingleIdView = searchMode === 'id' && searchQuery.trim() !== '';
  const totalPages =
    !isSingleIdView && pageSize > 0 && totalCount != null
      ? Math.max(1, Math.ceil(totalCount / pageSize))
      : 1;

  const nextStreamOffset = pageStartOffset + books.length;
  const remainingBooks =
    !isSingleIdView && totalCount != null
      ? Math.max(0, totalCount - nextStreamOffset)
      : 0;

  const progressPercent = useMemo(() => {
    if (!streamStats.expected || streamStats.expected <= 0) {
      return streaming ? 15 : 100;
    }
    return Math.min(100, Math.round((streamStats.received / streamStats.expected) * 100));
  }, [streamStats, streaming]);

  function handleStopStream() {
    if (abortRef.current) {
      userStoppedRef.current = true;
      abortRef.current.abort();
    }
  }

  function handleResumeOrStreamMore() {
    if (remainingBooks <= 0) return;
    setStatusMessage('');
    const batchSize = pageSize > 0 ? pageSize : 0;
    if (pageSize > 0) {
      const coveredEndPage = Math.floor((nextStreamOffset + pageSize - 1) / pageSize);
      setCurrentPage(Math.min(totalPages - 1, coveredEndPage));
    }
    loadBooks({
      mode: searchMode,
      query: searchQuery,
      genre: genreFilter,
      size: batchSize,
      delay: delayMs,
      append: true,
      customOffset: nextStreamOffset,
    });
  }

  function handlePageChange(nextPage) {
    if (nextPage < 0 || nextPage >= totalPages) return;
    setCurrentPage(nextPage);
    setStatusMessage('');
    loadBooks({
      mode: searchMode,
      query: searchQuery,
      genre: genreFilter,
      page: nextPage,
      size: pageSize,
      delay: delayMs,
    });
  }

  function handlePageSizeChange(nextSize) {
    setPageSize(nextSize);
    setCurrentPage(0);
    setStatusMessage('');
    loadBooks({
      mode: searchMode,
      query: searchQuery,
      genre: genreFilter,
      page: 0,
      size: nextSize,
      delay: delayMs,
    });
  }

  function handleDelayChange(nextDelay) {
    setDelayMs(nextDelay);
    setStatusMessage('');
    loadBooks({
      mode: searchMode,
      query: searchQuery,
      genre: genreFilter,
      page: currentPage,
      size: pageSize,
      delay: nextDelay,
    });
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    setCurrentPage(0);
    setStatusMessage('');
    loadBooks({
      mode: searchMode,
      query: searchQuery,
      genre: genreFilter,
      page: 0,
      size: pageSize,
      delay: delayMs,
    });
  }

  function handleResetSearch() {
    setSearchMode('title');
    setSearchQuery('');
    setGenreFilter('');
    setCurrentPage(0);
    setStatusMessage('');
    loadBooks({
      mode: 'title',
      query: '',
      genre: '',
      page: 0,
      size: pageSize,
      delay: delayMs,
    });
  }

  function handleGenreChange(nextGenre) {
    setGenreFilter(nextGenre);
    setCurrentPage(0);
    setStatusMessage('');
    const effectiveMode = searchMode === 'id' ? 'title' : searchMode;
    const effectiveQuery = searchMode === 'id' ? '' : searchQuery;
    if (searchMode === 'id') {
      setSearchMode('title');
      setSearchQuery('');
    }
    loadBooks({
      mode: effectiveMode,
      query: effectiveQuery,
      genre: nextGenre,
      page: 0,
      size: pageSize,
      delay: delayMs,
    });
  }

  function startCreate() {
    setEditingId(null);
    setFormData(EMPTY_FORM);
    setError('');
    setStatusMessage('');
  }

  function startEdit(book) {
    setEditingId(book.id);
    setFormData({
      title: book.title ?? '',
      author: book.author ?? '',
      genre: book.genre ?? '',
      publishedDate: book.publishedDate ?? '',
    });
    setError('');
    setStatusMessage('');
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setStatusMessage('');

    const payload = {
      title: formData.title.trim(),
      author: formData.author.trim(),
      genre: formData.genre.trim(),
      publishedDate: formData.publishedDate,
    };

    try {
      if (editingId != null) {
        setLastRequest(`PUT /books/${editingId}`);
        const updated = await updateBook(editingId, payload);
        setStatusMessage(`Updated "${updated.title}" (#${updated.id}).`);
      } else {
        setLastRequest('POST /books');
        const created = await createBook(payload);
        setStatusMessage(`Added "${created.title}" (#${created.id}).`);
      }
      setEditingId(null);
      setFormData(EMPTY_FORM);
      await Promise.all([
        refreshGenres(),
        loadBooks({
          mode: searchMode,
          query: searchQuery,
          genre: genreFilter,
          page: currentPage,
          size: pageSize,
          delay: delayMs,
        }),
      ]);
    } catch (err) {
      setError(`Save failed (${err.message}).`);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(book) {
    const confirmed = window.confirm(
      `Delete "${book.title}" by ${book.author} (#${book.id})?`
    );
    if (!confirmed) return;

    setError('');
    setStatusMessage('');
    try {
      setLastRequest(`DELETE /books/${book.id}`);
      await deleteBook(book.id);
      if (editingId === book.id) {
        setEditingId(null);
        setFormData(EMPTY_FORM);
      }
      setStatusMessage(`Deleted "${book.title}" (#${book.id}).`);
      await Promise.all([
        refreshGenres(),
        loadBooks({
          mode: searchMode,
          query: searchQuery,
          genre: genreFilter,
          page: currentPage,
          size: pageSize,
          delay: delayMs,
        }),
      ]);
    } catch (err) {
      setError(`Delete failed (${err.message}).`);
    }
  }

  const rangeLabel =
    books.length > 0
      ? `${pageStartOffset + 1}–${pageStartOffset + books.length}`
      : '0';

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>Reactive Books Manager</h1>
          <p className="subtitle">
            Reactive NDJSON streaming &amp; pagination client for Spring Boot WebFlux + R2DBC (
            <code>/books/stream</code>)
          </p>
        </div>
        <div className="request-pill" title="Last API call sent to backend">
          <span className="pill-label">Last call:</span>
          <code>{lastRequest}</code>
        </div>
      </header>

      {error && <div className="banner banner-error">{error}</div>}
      {statusMessage && <div className="banner banner-success">{statusMessage}</div>}

      <div className="layout">
        <section className="card main-panel">
          <form className="search-bar" onSubmit={handleSearchSubmit}>
            <div className="search-group">
              <select
                aria-label="Search field"
                value={searchMode}
                onChange={(e) => setSearchMode(e.target.value)}
              >
                <option value="title">Title contains</option>
                <option value="author">Author contains</option>
                <option value="id">Book ID</option>
              </select>
              <input
                type={searchMode === 'id' ? 'number' : 'text'}
                min={searchMode === 'id' ? '1' : undefined}
                placeholder={
                  searchMode === 'title'
                    ? 'Search by title (e.g. Foundation)...'
                    : searchMode === 'author'
                      ? 'Search by author (e.g. Asimov, Orwell)...'
                      : 'Enter book ID (e.g. 1)...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="filter-group">
              <select
                aria-label="Filter by genre"
                value={genreFilter}
                disabled={searchMode === 'id'}
                onChange={(e) => handleGenreChange(e.target.value)}
              >
                <option value="">All genres</option>
                {knownGenres.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <button type="submit" className="btn btn-primary">
                Stream Search
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleResetSearch}
              >
                Reset
              </button>
            </div>
          </form>

          <div className="stream-toolbar">
            <div className="stream-controls">
              <label className="inline-control">
                <span>Batch / Page:</span>
                <select
                  aria-label="Stream batch size"
                  value={pageSize}
                  disabled={isSingleIdView}
                  onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                >
                  {PAGE_SIZE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-control">
                <span>Stream pacing:</span>
                <select
                  aria-label="Reactive stream delay per book"
                  value={delayMs}
                  disabled={isSingleIdView}
                  onChange={(e) => handleDelayChange(Number(e.target.value))}
                >
                  {DELAY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="stream-actions">
              {streaming ? (
                <button
                  type="button"
                  className="btn btn-small btn-danger"
                  onClick={handleStopStream}
                >
                  Stop Stream
                </button>
              ) : (
                <>
                  {streamCancelled && remainingBooks > 0 && (
                    <button
                      type="button"
                      className="btn btn-small btn-primary"
                      onClick={handleResumeOrStreamMore}
                    >
                      Resume Stream (+{pageSize > 0 ? Math.min(pageSize, remainingBooks) : remainingBooks})
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-small btn-ghost"
                    onClick={() =>
                      loadBooks({
                        mode: searchMode,
                        query: searchQuery,
                        genre: genreFilter,
                        page: currentPage,
                        size: pageSize,
                        delay: delayMs,
                      })
                    }
                  >
                    Re-stream
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="stream-status-bar">
            <div className="stream-status-text">
              <span
                className={`status-dot ${
                  streaming
                    ? 'dot-streaming'
                    : streamCancelled
                      ? 'dot-cancelled'
                      : 'dot-complete'
                }`}
              />
              {streaming ? (
                <span>
                  <strong>Streaming live via NDJSON...</strong> {streamStats.received}
                  {streamStats.expected != null ? ` / ${streamStats.expected}` : ''} books
                  received ({streamStats.elapsedMs} ms)
                </span>
              ) : streamCancelled ? (
                <span>
                  <strong>Stream cancelled</strong> after {books.length} books (
                  {streamStats.elapsedMs} ms) — reactive Flux subscription aborted
                </span>
              ) : (
                <span>
                  Streamed <strong>{streamStats.received}</strong>{' '}
                  {streamStats.received === 1 ? 'book' : 'books'} in{' '}
                  <strong>{streamStats.elapsedMs} ms</strong>
                  {totalCount != null && !isSingleIdView && (
                    <>
                      {' '}
                      • Showing <strong>{rangeLabel}</strong> of{' '}
                      <strong>{totalCount}</strong> matching
                    </>
                  )}
                </span>
              )}
            </div>
            <div className="progress-track" aria-hidden="true">
              <div
                className={`progress-fill ${
                  streaming
                    ? 'fill-streaming'
                    : streamCancelled
                      ? 'fill-cancelled'
                      : 'fill-complete'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div className="list-header">
            <h2>
              Books{' '}
              <span className="count-badge" title="Currently loaded rows / Total matching in DB">
                {totalCount != null && !isSingleIdView
                  ? `${books.length} / ${totalCount}`
                  : books.length}
              </span>
            </h2>
            {!isSingleIdView && pageSize > 0 && totalCount != null && totalCount > 0 && (
              <span className="page-indicator">
                Page {currentPage + 1} of {totalPages}
              </span>
            )}
          </div>

          {books.length === 0 && streaming ? (
            <div className="empty-state">
              Opening reactive NDJSON stream from Spring WebFlux + R2DBC...
            </div>
          ) : books.length === 0 ? (
            <div className="empty-state">
              No books match your query. Try resetting filters or adding a new book.
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="books-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>Author</th>
                    <th>Genre</th>
                    <th>Published</th>
                    <th className="actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {books.map((book) => (
                    <tr
                      key={book.id}
                      className={`book-row ${editingId === book.id ? 'row-editing' : ''}`}
                    >
                      <td className="id-cell">#{book.id}</td>
                      <td className="title-cell">{book.title}</td>
                      <td>{book.author}</td>
                      <td>
                        <span className="genre-tag">{book.genre}</span>
                      </td>
                      <td className="date-cell">{book.publishedDate}</td>
                      <td className="actions-col">
                        <button
                          type="button"
                          className="btn btn-small btn-secondary"
                          onClick={() => startEdit(book)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-small btn-danger"
                          onClick={() => handleDelete(book)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!isSingleIdView && totalCount != null && totalCount > 0 && (
            <div className="pagination-bar">
              <div className="pagination-summary">
                Showing <strong>{rangeLabel}</strong> of <strong>{totalCount}</strong> books
              </div>

              <div className="pagination-controls">
                {pageSize > 0 && totalPages > 1 && (
                  <div className="page-buttons" role="navigation" aria-label="Streamed pages">
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={currentPage === 0}
                      onClick={() => handlePageChange(currentPage - 1)}
                    >
                      ← Prev
                    </button>

                    {buildPageNumbers(currentPage, totalPages).map((item) =>
                      typeof item === 'string' ? (
                        <span key={item} className="page-ellipsis">
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          className={`btn btn-small ${
                            item === currentPage ? 'btn-primary' : 'btn-secondary'
                          }`}
                          onClick={() => handlePageChange(item)}
                        >
                          {item + 1}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      disabled={currentPage >= totalPages - 1}
                      onClick={() => handlePageChange(currentPage + 1)}
                    >
                      Next →
                    </button>
                  </div>
                )}

                {!streaming && remainingBooks > 0 && (
                  <button
                    type="button"
                    className="btn btn-small btn-ghost stream-more-btn"
                    onClick={handleResumeOrStreamMore}
                    title="Stream and append the next batch of books onto the current table"
                  >
                    + Stream Next {pageSize > 0 ? Math.min(pageSize, remainingBooks) : remainingBooks}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        <aside className="card form-panel">
          <div className="form-header">
            <h2>{editingId != null ? `Edit Book #${editingId}` : 'Add New Book'}</h2>
            {editingId != null && (
              <button
                type="button"
                className="btn btn-small btn-ghost"
                onClick={startCreate}
              >
                + New instead
              </button>
            )}
          </div>

          <form className="book-form" onSubmit={handleFormSubmit}>
            <label>
              <span>Title</span>
              <input
                type="text"
                required
                placeholder="e.g. Foundation"
                value={formData.title}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, title: e.target.value }))
                }
              />
            </label>

            <label>
              <span>Author</span>
              <input
                type="text"
                required
                placeholder="e.g. Isaac Asimov"
                value={formData.author}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, author: e.target.value }))
                }
              />
            </label>

            <label>
              <span>Genre</span>
              <input
                type="text"
                required
                list="genre-suggestions"
                placeholder="e.g. Science Fiction"
                value={formData.genre}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, genre: e.target.value }))
                }
              />
              <datalist id="genre-suggestions">
                {knownGenres.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </label>

            <label>
              <span>Published Date</span>
              <input
                type="date"
                required
                value={formData.publishedDate}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    publishedDate: e.target.value,
                  }))
                }
              />
            </label>

            <div className="form-actions">
              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : editingId != null
                    ? 'Save Changes'
                    : 'Create Book'}
              </button>
              {editingId != null && (
                <button
                  type="button"
                  className="btn btn-secondary btn-block"
                  onClick={startCreate}
                  disabled={saving}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </aside>
      </div>
    </div>
  );
}
