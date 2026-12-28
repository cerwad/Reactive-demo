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

export default function BooksTable({
  books,
  totalCount,
  isSingleIdView,
  pageSize,
  currentPage,
  totalPages,
  streaming,
  editingId,
  rangeLabel,
  remainingBooks,
  onStartEdit,
  onDelete,
  onPageChange,
  onStreamMore,
}) {
  return (
    <>
      <div className="list-header">
        <h2>
          Books{' '}
          <span
            className="count-badge"
            title="Currently loaded rows / Total matching in DB"
          >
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
                      onClick={() => onStartEdit(book)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-small btn-danger"
                      onClick={() => onDelete(book)}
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
            Showing <strong>{rangeLabel}</strong> of <strong>{totalCount}</strong>{' '}
            books
          </div>

          <div className="pagination-controls">
            {pageSize > 0 && totalPages > 1 && (
              <div
                className="page-buttons"
                role="navigation"
                aria-label="Streamed pages"
              >
                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={currentPage === 0}
                  onClick={() => onPageChange(currentPage - 1)}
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
                      onClick={() => onPageChange(item)}
                    >
                      {item + 1}
                    </button>
                  )
                )}

                <button
                  type="button"
                  className="btn btn-small btn-secondary"
                  disabled={currentPage >= totalPages - 1}
                  onClick={() => onPageChange(currentPage + 1)}
                >
                  Next →
                </button>
              </div>
            )}

            {!streaming && remainingBooks > 0 && (
              <button
                type="button"
                className="btn btn-small btn-ghost stream-more-btn"
                onClick={onStreamMore}
                title="Stream and append the next batch of books onto the current table"
              >
                + Stream Next{' '}
                {pageSize > 0 ? Math.min(pageSize, remainingBooks) : remainingBooks}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
