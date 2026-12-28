import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createBook,
  deleteBook,
  fetchBookById,
  fetchBooksCount,
  fetchGenres,
  formatApiError,
  updateBook,
} from './api/books';
import BookForm from './components/BookForm';
import BooksTable from './components/BooksTable';
import SearchToolbar from './components/SearchToolbar';
import { useBookStream } from './hooks/useBookStream';

const EMPTY_FORM = {
  title: '',
  author: '',
  genre: '',
  publishedDate: '',
};

export default function App() {
  const queryClient = useQueryClient();

  // Draft search inputs vs. committed search filter
  const [searchMode, setSearchMode] = useState('title');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearch, setActiveSearch] = useState({ mode: 'title', query: '' });
  const [genreFilter, setGenreFilter] = useState('');

  // Stream & pagination controls
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(0);
  const [delayMs, setDelayMs] = useState(25);

  // Create / Edit form & feedback banners
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [actionError, setActionError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [lastActionCall, setLastActionCall] = useState('');

  // RxJS-powered NDJSON stream state
  const {
    books: streamedBooks,
    pageStartOffset,
    streaming: streamActive,
    streamCancelled,
    streamError,
    lastStreamUrl,
    stats,
    startStream,
    stopStream,
    resetStreamIdle,
    clearStreamError,
  } = useBookStream();

  const isSingleIdView =
    activeSearch.mode === 'id' && activeSearch.query.trim() !== '';

  const activeFilters = useMemo(
    () => ({
      title: activeSearch.mode === 'title' ? activeSearch.query : '',
      author: activeSearch.mode === 'author' ? activeSearch.query : '',
      genre: isSingleIdView ? '' : genreFilter,
    }),
    [activeSearch, genreFilter, isSingleIdView]
  );

  // Declarative server queries via TanStack Query (automatic AbortSignal & caching)
  const genresQuery = useQuery({
    queryKey: ['genres'],
    queryFn: ({ signal }) => fetchGenres({ signal }),
  });

  const countQuery = useQuery({
    queryKey: ['books', 'count', activeFilters],
    queryFn: ({ signal }) => fetchBooksCount(activeFilters, { signal }),
    enabled: !isSingleIdView,
  });

  const singleBookQuery = useQuery({
    queryKey: ['books', 'byId', activeSearch.query],
    queryFn: async ({ signal }) => {
      const startedAt = performance.now();
      const book = await fetchBookById(activeSearch.query, { signal });
      return {
        book,
        elapsedMs: Math.round(performance.now() - startedAt),
      };
    },
    enabled: isSingleIdView,
    retry: false,
  });

  // Trigger initial NDJSON stream on mount
  useEffect(() => {
    startStream({
      title: '',
      author: '',
      genre: '',
      page: 0,
      size: 25,
      delayMs: 25,
    });
  }, [startStream]);

  const triggerStream = useCallback(
    ({
      mode = activeSearch.mode,
      query = activeSearch.query,
      genre = genreFilter,
      page = currentPage,
      size = pageSize,
      delay = delayMs,
      append = false,
      customOffset = null,
    } = {}) => {
      const trimmed = query.trim();
      setActionError('');
      clearStreamError();
      setLastActionCall('');

      if (mode === 'id' && trimmed) {
        resetStreamIdle();
        return;
      }

      startStream({
        title: mode === 'title' ? trimmed : '',
        author: mode === 'author' ? trimmed : '',
        genre: genre.trim(),
        page,
        size,
        delayMs: delay,
        append,
        customOffset,
      });
    },
    [
      activeSearch,
      clearStreamError,
      currentPage,
      delayMs,
      genreFilter,
      pageSize,
      resetStreamIdle,
      startStream,
    ]
  );

  // Derived view data unifying stream mode and single-ID mode
  const books = useMemo(() => {
    if (!isSingleIdView) return streamedBooks;
    return singleBookQuery.data?.book ? [singleBookQuery.data.book] : [];
  }, [isSingleIdView, singleBookQuery.data, streamedBooks]);

  const totalCount = isSingleIdView
    ? singleBookQuery.isSuccess
      ? books.length
      : singleBookQuery.isError
        ? 0
        : null
    : (countQuery.data ?? null);

  const streaming = isSingleIdView ? singleBookQuery.isFetching : streamActive;

  // Step back automatically if current page becomes empty after a deletion
  useEffect(() => {
    if (
      !isSingleIdView &&
      !streamActive &&
      !streamCancelled &&
      stats.completedTick > 0 &&
      pageSize > 0 &&
      currentPage > 0 &&
      streamedBooks.length === 0 &&
      totalCount != null &&
      totalCount > 0
    ) {
      const lastValidPage = Math.max(0, Math.ceil(totalCount / pageSize) - 1);
      if (lastValidPage !== currentPage) {
        setCurrentPage(lastValidPage);
        triggerStream({ page: lastValidPage });
      }
    }
  }, [
    currentPage,
    isSingleIdView,
    pageSize,
    stats.completedTick,
    streamActive,
    streamCancelled,
    streamedBooks.length,
    totalCount,
    triggerStream,
  ]);

  // Declarative CRUD mutations with automatic cache invalidation
  const refreshAfterMutation = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['genres'] }),
      queryClient.invalidateQueries({ queryKey: ['books'] }),
    ]);
    if (isSingleIdView) {
      singleBookQuery.refetch();
    } else {
      triggerStream();
    }
  }, [isSingleIdView, queryClient, singleBookQuery, triggerStream]);

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id != null ? updateBook(id, payload) : createBook(payload),
    onMutate: ({ id }) => {
      setActionError('');
      setStatusMessage('');
      setLastActionCall(id != null ? `PUT /books/${id}` : 'POST /books');
    },
    onSuccess: async (saved, { id }) => {
      setStatusMessage(
        id != null
          ? `Updated "${saved.title}" (#${saved.id}).`
          : `Added "${saved.title}" (#${saved.id}).`
      );
      setEditingId(null);
      setFormData(EMPTY_FORM);
      await refreshAfterMutation();
    },
    onError: async (err) => {
      const msg = await formatApiError(err);
      setActionError(`Save failed (${msg}).`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (book) => deleteBook(book.id),
    onMutate: (book) => {
      setActionError('');
      setStatusMessage('');
      setLastActionCall(`DELETE /books/${book.id}`);
    },
    onSuccess: async (_, book) => {
      if (editingId === book.id) {
        setEditingId(null);
        setFormData(EMPTY_FORM);
      }
      setStatusMessage(`Deleted "${book.title}" (#${book.id}).`);
      await refreshAfterMutation();
    },
    onError: async (err) => {
      const msg = await formatApiError(err);
      setActionError(`Delete failed (${msg}).`);
    },
  });

  const knownGenres = useMemo(() => {
    const merged = new Set(Array.isArray(genresQuery.data) ? genresQuery.data : []);
    books.forEach((b) => {
      if (b.genre) merged.add(b.genre);
    });
    return Array.from(merged).sort();
  }, [books, genresQuery.data]);

  const effectiveOffset = isSingleIdView ? 0 : pageStartOffset;
  const totalPages =
    !isSingleIdView && pageSize > 0 && totalCount != null
      ? Math.max(1, Math.ceil(totalCount / pageSize))
      : 1;

  const nextStreamOffset = effectiveOffset + books.length;
  const remainingBooks =
    !isSingleIdView && totalCount != null
      ? Math.max(0, totalCount - nextStreamOffset)
      : 0;

  const expectedItems = useMemo(() => {
    if (isSingleIdView) return 1;
    if (totalCount != null) {
      const remainingFromStart = Math.max(0, totalCount - effectiveOffset);
      return pageSize > 0
        ? Math.min(pageSize, remainingFromStart)
        : remainingFromStart;
    }
    return pageSize > 0 ? pageSize : null;
  }, [effectiveOffset, isSingleIdView, pageSize, totalCount]);

  const streamStats = useMemo(() => {
    if (isSingleIdView) {
      return {
        received: books.length,
        expected: singleBookQuery.isError ? 0 : 1,
        elapsedMs: singleBookQuery.data?.elapsedMs ?? 0,
      };
    }
    return {
      received: stats.received,
      expected: expectedItems,
      elapsedMs: stats.elapsedMs,
    };
  }, [books.length, expectedItems, isSingleIdView, singleBookQuery, stats]);

  const progressPercent = useMemo(() => {
    if (!streamStats.expected || streamStats.expected <= 0) {
      return streaming ? 15 : 100;
    }
    return Math.min(
      100,
      Math.round((streamStats.received / streamStats.expected) * 100)
    );
  }, [streamStats, streaming]);

  const singleIdError = useMemo(() => {
    if (!isSingleIdView || !singleBookQuery.error) return '';
    const status = singleBookQuery.error?.response?.status;
    if (status === 404) {
      return `No book found with ID ${activeSearch.query}.`;
    }
    return `Could not load book #${activeSearch.query} (${singleBookQuery.error.message}).`;
  }, [activeSearch.query, isSingleIdView, singleBookQuery.error]);

  const errorBanner = actionError || singleIdError || streamError;

  const lastRequest =
    lastActionCall ||
    (isSingleIdView ? `GET /books/${activeSearch.query}` : lastStreamUrl);

  const rangeLabel =
    books.length > 0
      ? `${effectiveOffset + 1}–${effectiveOffset + books.length}`
      : '0';

  // UI event handlers
  function handleSearchSubmit(e) {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    const nextActive = { mode: searchMode, query: trimmed };
    setActiveSearch(nextActive);
    setCurrentPage(0);
    setStatusMessage('');

    if (searchMode === 'id' && trimmed) {
      setActionError('');
      clearStreamError();
      setLastActionCall('');
      resetStreamIdle();
      if (activeSearch.mode === 'id' && activeSearch.query === trimmed) {
        singleBookQuery.refetch();
      }
      return;
    }

    triggerStream({
      mode: searchMode,
      query: trimmed,
      genre: genreFilter,
      page: 0,
    });
  }

  function handleResetSearch() {
    setSearchMode('title');
    setSearchQuery('');
    setActiveSearch({ mode: 'title', query: '' });
    setGenreFilter('');
    setCurrentPage(0);
    setStatusMessage('');
    triggerStream({ mode: 'title', query: '', genre: '', page: 0 });
  }

  function handleGenreChange(nextGenre) {
    setGenreFilter(nextGenre);
    setCurrentPage(0);
    setStatusMessage('');
    const nextMode = searchMode === 'id' ? 'title' : activeSearch.mode;
    const nextQuery = searchMode === 'id' ? '' : activeSearch.query;
    if (searchMode === 'id') {
      setSearchMode('title');
      setSearchQuery('');
      setActiveSearch({ mode: 'title', query: '' });
    }
    triggerStream({ mode: nextMode, query: nextQuery, genre: nextGenre, page: 0 });
  }

  function handlePageChange(nextPage) {
    if (nextPage < 0 || nextPage >= totalPages) return;
    setCurrentPage(nextPage);
    setStatusMessage('');
    triggerStream({ page: nextPage });
  }

  function handlePageSizeChange(nextSize) {
    setPageSize(nextSize);
    setCurrentPage(0);
    setStatusMessage('');
    triggerStream({ page: 0, size: nextSize });
  }

  function handleDelayChange(nextDelay) {
    setDelayMs(nextDelay);
    setStatusMessage('');
    triggerStream({ delay: nextDelay });
  }

  function handleResumeOrStreamMore() {
    if (remainingBooks <= 0) return;
    setStatusMessage('');
    const batchSize = pageSize > 0 ? pageSize : 0;
    if (pageSize > 0) {
      const coveredEndPage = Math.floor(
        (nextStreamOffset + pageSize - 1) / pageSize
      );
      setCurrentPage(Math.min(totalPages - 1, coveredEndPage));
    }
    triggerStream({
      size: batchSize,
      append: true,
      customOffset: nextStreamOffset,
    });
  }

  function handleRestream() {
    setStatusMessage('');
    if (isSingleIdView) {
      singleBookQuery.refetch();
    } else {
      triggerStream();
    }
  }

  function startCreate() {
    setEditingId(null);
    setFormData(EMPTY_FORM);
    setActionError('');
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
    setActionError('');
    setStatusMessage('');
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    saveMutation.mutate({
      id: editingId,
      payload: {
        title: formData.title.trim(),
        author: formData.author.trim(),
        genre: formData.genre.trim(),
        publishedDate: formData.publishedDate,
      },
    });
  }

  function handleDelete(book) {
    const confirmed = window.confirm(
      `Delete "${book.title}" by ${book.author} (#${book.id})?`
    );
    if (confirmed) {
      deleteMutation.mutate(book);
    }
  }

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>Reactive Books Manager</h1>
          <p className="subtitle">
            Reactive NDJSON streaming &amp; pagination powered by{' '}
            <strong>RxJS</strong> + <strong>TanStack Query</strong> +{' '}
            <code>ndjson-readablestream</code> (<code>/books/stream</code>)
          </p>
        </div>
        <div className="request-pill" title="Last API call sent to backend">
          <span className="pill-label">Last call:</span>
          <code>{lastRequest}</code>
        </div>
      </header>

      {errorBanner && <div className="banner banner-error">{errorBanner}</div>}
      {statusMessage && (
        <div className="banner banner-success">{statusMessage}</div>
      )}

      <div className="layout">
        <section className="card main-panel">
          <SearchToolbar
            searchMode={searchMode}
            onSearchModeChange={setSearchMode}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            genreFilter={genreFilter}
            onGenreChange={handleGenreChange}
            knownGenres={knownGenres}
            onSearchSubmit={handleSearchSubmit}
            onResetSearch={handleResetSearch}
            pageSize={pageSize}
            onPageSizeChange={handlePageSizeChange}
            delayMs={delayMs}
            onDelayChange={handleDelayChange}
            isSingleIdView={isSingleIdView}
            streaming={streaming}
            streamCancelled={streamCancelled}
            remainingBooks={remainingBooks}
            onStopStream={stopStream}
            onResumeOrStreamMore={handleResumeOrStreamMore}
            onRestream={handleRestream}
            streamStats={streamStats}
            booksCount={books.length}
            totalCount={totalCount}
            rangeLabel={rangeLabel}
            progressPercent={progressPercent}
          />

          <BooksTable
            books={books}
            totalCount={totalCount}
            isSingleIdView={isSingleIdView}
            pageSize={pageSize}
            currentPage={currentPage}
            totalPages={totalPages}
            streaming={streaming}
            editingId={editingId}
            rangeLabel={rangeLabel}
            remainingBooks={remainingBooks}
            onStartEdit={startEdit}
            onDelete={handleDelete}
            onPageChange={handlePageChange}
            onStreamMore={handleResumeOrStreamMore}
          />
        </section>

        <BookForm
          editingId={editingId}
          formData={formData}
          onFormChange={setFormData}
          knownGenres={knownGenres}
          saving={saveMutation.isPending}
          onSubmit={handleFormSubmit}
          onStartCreate={startCreate}
        />
      </div>
    </div>
  );
}
