import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildBooksUrl,
  createBook,
  deleteBook,
  fetchBookById,
  fetchBooks,
  updateBook,
} from './api/books';

const EMPTY_FORM = {
  title: '',
  author: '',
  genre: '',
  publishedDate: '',
};

export default function App() {
  const [books, setBooks] = useState([]);
  const [allGenres, setAllGenres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [lastRequest, setLastRequest] = useState('GET /books');

  // Search state
  const [searchMode, setSearchMode] = useState('title'); // 'title' | 'author' | 'id'
  const [searchQuery, setSearchQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState('');

  // Form state (create or edit)
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);

  const loadBooks = useCallback(async ({ mode, query, genre } = {}) => {
    setLoading(true);
    setError('');
    try {
      const trimmedQuery = (query ?? '').trim();
      const trimmedGenre = (genre ?? '').trim();

      if (mode === 'id' && trimmedQuery) {
        setLastRequest(`GET /books/${trimmedQuery}`);
        const book = await fetchBookById(trimmedQuery);
        setBooks(book ? [book] : []);
      } else {
        const filters = {
          title: mode === 'title' ? trimmedQuery : '',
          author: mode === 'author' ? trimmedQuery : '',
          genre: trimmedGenre,
        };
        setLastRequest(`GET ${buildBooksUrl(filters)}`);
        const data = await fetchBooks(filters);
        setBooks(data);

        // Keep known genres updated when viewing unfiltered list
        if (!trimmedQuery && !trimmedGenre) {
          const genres = Array.from(
            new Set(data.map((b) => b.genre).filter(Boolean))
          ).sort();
          setAllGenres(genres);
        }
      }
    } catch (err) {
      if (mode === 'id' && String(err.message).includes('404')) {
        setBooks([]);
        setError(`No book found with ID ${query.trim()}.`);
      } else {
        setError(
          `Could not load books (${err.message}). Make sure the Spring Boot backend is running on port 8080.`
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBooks({ mode: 'title', query: '', genre: '' });
  }, [loadBooks]);

  const knownGenres = useMemo(() => {
    const merged = new Set(allGenres);
    books.forEach((b) => {
      if (b.genre) merged.add(b.genre);
    });
    return Array.from(merged).sort();
  }, [allGenres, books]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    setStatusMessage('');
    loadBooks({ mode: searchMode, query: searchQuery, genre: genreFilter });
  }

  function handleResetSearch() {
    setSearchMode('title');
    setSearchQuery('');
    setGenreFilter('');
    setStatusMessage('');
    loadBooks({ mode: 'title', query: '', genre: '' });
  }

  function handleGenreChange(nextGenre) {
    setGenreFilter(nextGenre);
    setStatusMessage('');
    const effectiveMode = searchMode === 'id' ? 'title' : searchMode;
    if (searchMode === 'id') {
      setSearchMode('title');
      setSearchQuery('');
    }
    loadBooks({
      mode: effectiveMode,
      query: searchMode === 'id' ? '' : searchQuery,
      genre: nextGenre,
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
      await loadBooks({ mode: searchMode, query: searchQuery, genre: genreFilter });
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
      await loadBooks({ mode: searchMode, query: searchQuery, genre: genreFilter });
    } catch (err) {
      setError(`Delete failed (${err.message}).`);
    }
  }

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>Reactive Books Manager</h1>
          <p className="subtitle">
            Test client for Spring Boot WebFlux + R2DBC (<code>/books</code>)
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
                <option value="author">Author (exact)</option>
                <option value="id">Book ID</option>
              </select>
              <input
                type={searchMode === 'id' ? 'number' : 'text'}
                min={searchMode === 'id' ? '1' : undefined}
                placeholder={
                  searchMode === 'title'
                    ? 'Search by title (e.g. Dune)...'
                    : searchMode === 'author'
                      ? 'Exact author (e.g. George Orwell)...'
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
                Search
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

          <div className="list-header">
            <h2>
              Books <span className="count-badge">{books.length}</span>
            </h2>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() =>
                loadBooks({ mode: searchMode, query: searchQuery, genre: genreFilter })
              }
              disabled={loading}
            >
              {loading ? 'Loading...' : 'Refresh'}
            </button>
          </div>

          {loading ? (
            <div className="empty-state">Loading books from reactive backend...</div>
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
                      className={editingId === book.id ? 'row-editing' : ''}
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
