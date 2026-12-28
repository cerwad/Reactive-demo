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

export default function SearchToolbar({
  searchMode,
  onSearchModeChange,
  searchQuery,
  onSearchQueryChange,
  genreFilter,
  onGenreChange,
  knownGenres,
  onSearchSubmit,
  onResetSearch,
  pageSize,
  onPageSizeChange,
  delayMs,
  onDelayChange,
  isSingleIdView,
  streaming,
  streamCancelled,
  remainingBooks,
  onStopStream,
  onResumeOrStreamMore,
  onRestream,
  streamStats,
  booksCount,
  totalCount,
  rangeLabel,
  progressPercent,
}) {
  return (
    <>
      <form className="search-bar" onSubmit={onSearchSubmit}>
        <div className="search-group">
          <select
            aria-label="Search field"
            value={searchMode}
            onChange={(e) => onSearchModeChange(e.target.value)}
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
            onChange={(e) => onSearchQueryChange(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <select
            aria-label="Filter by genre"
            value={genreFilter}
            disabled={searchMode === 'id'}
            onChange={(e) => onGenreChange(e.target.value)}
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
            onClick={onResetSearch}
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
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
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
              onChange={(e) => onDelayChange(Number(e.target.value))}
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
          {streaming && !isSingleIdView ? (
            <button
              type="button"
              className="btn btn-small btn-danger"
              onClick={onStopStream}
            >
              Stop Stream
            </button>
          ) : (
            !streaming && (
              <>
                {streamCancelled && remainingBooks > 0 && (
                  <button
                    type="button"
                    className="btn btn-small btn-primary"
                    onClick={onResumeOrStreamMore}
                  >
                    Resume Stream (+
                    {pageSize > 0
                      ? Math.min(pageSize, remainingBooks)
                      : remainingBooks}
                    )
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-small btn-ghost"
                  onClick={onRestream}
                >
                  Re-stream
                </button>
              </>
            )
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
              {streamStats.expected != null ? ` / ${streamStats.expected}` : ''}{' '}
              books received ({streamStats.elapsedMs} ms)
            </span>
          ) : streamCancelled ? (
            <span>
              <strong>Stream cancelled</strong> after {booksCount} books (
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
    </>
  );
}
