export default function BookForm({
  editingId,
  formData,
  onFormChange,
  knownGenres,
  saving,
  onSubmit,
  onStartCreate,
}) {
  return (
    <aside className="card form-panel">
      <div className="form-header">
        <h2>{editingId != null ? `Edit Book #${editingId}` : 'Add New Book'}</h2>
        {editingId != null && (
          <button
            type="button"
            className="btn btn-small btn-ghost"
            onClick={onStartCreate}
          >
            + New instead
          </button>
        )}
      </div>

      <form className="book-form" onSubmit={onSubmit}>
        <label>
          <span>Title</span>
          <input
            type="text"
            required
            placeholder="e.g. Foundation"
            value={formData.title}
            onChange={(e) =>
              onFormChange((prev) => ({ ...prev, title: e.target.value }))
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
              onFormChange((prev) => ({ ...prev, author: e.target.value }))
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
              onFormChange((prev) => ({ ...prev, genre: e.target.value }))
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
              onFormChange((prev) => ({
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
              onClick={onStartCreate}
              disabled={saving}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
