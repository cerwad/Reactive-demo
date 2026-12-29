import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, finalize, map, of, switchMap } from 'rxjs';
import { BookFormComponent } from './components/book-form/book-form.component';
import { BooksTableComponent } from './components/books-table/books-table.component';
import { SearchToolbarComponent } from './components/search-toolbar/search-toolbar.component';
import {
  Book,
  BookFilters,
  BookPayload,
  SearchMode,
  StreamStats,
} from './models/book.model';
import { BookStreamService } from './services/book-stream.service';
import { BooksApiService, formatApiError } from './services/books-api.service';

const EMPTY_FORM: BookPayload = {
  title: '',
  author: '',
  genre: '',
  publishedDate: '',
};

interface SingleBookState {
  status: 'idle' | 'loading' | 'success' | 'error';
  book: Book | null;
  elapsedMs: number;
  error: string;
}

@Component({
  selector: 'app-root',
  imports: [SearchToolbarComponent, BooksTableComponent, BookFormComponent],
  providers: [BookStreamService],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private readonly api = inject(BooksApiService);
  protected readonly stream = inject(BookStreamService);

  // Draft search inputs vs. committed search filter
  readonly searchMode = signal<SearchMode>('title');
  readonly searchQuery = signal<string>('');
  readonly activeSearch = signal<{ mode: SearchMode; query: string }>({
    mode: 'title',
    query: '',
  });
  readonly genreFilter = signal<string>('');

  // Stream & pagination controls
  readonly pageSize = signal<number>(25);
  readonly currentPage = signal<number>(0);
  readonly delayMs = signal<number>(25);

  // Create / Edit form & feedback banners
  readonly editingId = signal<number | null>(null);
  readonly formData = signal<BookPayload>({ ...EMPTY_FORM });
  readonly saving = signal<boolean>(false);
  readonly actionError = signal<string>('');
  readonly statusMessage = signal<string>('');
  readonly lastActionCall = signal<string>('');

  // Reactive server state backed by RxJS switchMap pipelines
  private readonly fetchedGenres = signal<string[]>([]);
  private readonly fetchedCount = signal<number | null>(null);
  private readonly singleBookState = signal<SingleBookState>({
    status: 'idle',
    book: null,
    elapsedMs: 0,
    error: '',
  });
  private readonly refreshTick = signal<number>(0);
  private readonly singleIdRefetchTick = signal<number>(0);
  private readonly countCache = new Map<string, number>();

  readonly isSingleIdView = computed(
    () =>
      this.activeSearch().mode === 'id' &&
      this.activeSearch().query.trim() !== ''
  );

  readonly activeFilters = computed<BookFilters>(() => {
    const active = this.activeSearch();
    return {
      title: active.mode === 'title' ? active.query : '',
      author: active.mode === 'author' ? active.query : '',
      genre: this.isSingleIdView() ? '' : this.genreFilter(),
    };
  });

  private readonly countQueryKey = computed(() => {
    if (this.isSingleIdView()) return null;
    return {
      filters: this.activeFilters(),
      tick: this.refreshTick(),
    };
  });

  private readonly singleIdQueryKey = computed(() => {
    if (!this.isSingleIdView()) return null;
    return {
      id: this.activeSearch().query.trim(),
      tick: this.singleIdRefetchTick(),
    };
  });

  readonly books = computed<Book[]>(() => {
    if (!this.isSingleIdView()) {
      return this.stream.books();
    }
    const book = this.singleBookState().book;
    return book ? [book] : [];
  });

  readonly totalCount = computed<number | null>(() => {
    if (this.isSingleIdView()) {
      const st = this.singleBookState();
      if (st.status === 'success') return this.books().length;
      if (st.status === 'error') return 0;
      return null;
    }
    return this.fetchedCount();
  });

  readonly streaming = computed<boolean>(() =>
    this.isSingleIdView()
      ? this.singleBookState().status === 'loading'
      : this.stream.streaming()
  );

  readonly knownGenres = computed<string[]>(() => {
    const merged = new Set<string>(this.fetchedGenres());
    for (const book of this.books()) {
      if (book.genre) {
        merged.add(book.genre);
      }
    }
    return Array.from(merged).sort();
  });

  readonly effectiveOffset = computed<number>(() =>
    this.isSingleIdView() ? 0 : this.stream.pageStartOffset()
  );

  readonly totalPages = computed<number>(() => {
    const total = this.totalCount();
    const size = this.pageSize();
    return !this.isSingleIdView() && size > 0 && total != null
      ? Math.max(1, Math.ceil(total / size))
      : 1;
  });

  readonly nextStreamOffset = computed<number>(
    () => this.effectiveOffset() + this.books().length
  );

  readonly remainingBooks = computed<number>(() => {
    const total = this.totalCount();
    return !this.isSingleIdView() && total != null
      ? Math.max(0, total - this.nextStreamOffset())
      : 0;
  });

  readonly expectedItems = computed<number | null>(() => {
    if (this.isSingleIdView()) return 1;
    const total = this.totalCount();
    const size = this.pageSize();
    if (total != null) {
      const remainingFromStart = Math.max(0, total - this.effectiveOffset());
      return size > 0 ? Math.min(size, remainingFromStart) : remainingFromStart;
    }
    return size > 0 ? size : null;
  });

  readonly streamStats = computed<StreamStats>(() => {
    if (this.isSingleIdView()) {
      const st = this.singleBookState();
      return {
        received: this.books().length,
        expected: st.status === 'error' ? 0 : 1,
        elapsedMs: st.elapsedMs,
      };
    }
    const s = this.stream.stats();
    return {
      received: s.received,
      expected: this.expectedItems(),
      elapsedMs: s.elapsedMs,
    };
  });

  readonly progressPercent = computed<number>(() => {
    const stats = this.streamStats();
    if (!stats.expected || stats.expected <= 0) {
      return this.streaming() ? 15 : 100;
    }
    return Math.min(100, Math.round((stats.received / stats.expected) * 100));
  });

  readonly errorBanner = computed<string>(() => {
    const singleErr = this.isSingleIdView() ? this.singleBookState().error : '';
    return this.actionError() || singleErr || this.stream.streamError();
  });

  readonly lastRequest = computed<string>(() => {
    if (this.lastActionCall()) return this.lastActionCall();
    if (this.isSingleIdView()) {
      return `GET /books/${this.activeSearch().query}`;
    }
    return this.stream.lastStreamUrl();
  });

  readonly rangeLabel = computed<string>(() => {
    const len = this.books().length;
    if (len === 0) return '0';
    const start = this.effectiveOffset();
    return `${start + 1}–${start + len}`;
  });

  constructor() {
    // Declarative genres query (automatic cancellation via switchMap)
    toObservable(this.refreshTick)
      .pipe(
        switchMap(() =>
          this.api.fetchGenres$().pipe(catchError(() => of(null)))
        ),
        takeUntilDestroyed()
      )
      .subscribe((genres) => {
        if (Array.isArray(genres)) {
          this.fetchedGenres.set(genres);
        }
      });

    // Declarative count query (automatic cancellation & cache invalidation)
    toObservable(this.countQueryKey)
      .pipe(
        switchMap((query) => {
          if (query == null) return EMPTY;
          const cacheKey = JSON.stringify(query.filters);
          const cached = this.countCache.get(cacheKey);
          this.fetchedCount.set(cached ?? null);
          return this.api.fetchBooksCount$(query.filters).pipe(
            map((count) => ({ cacheKey, count })),
            catchError(() => of(null))
          );
        }),
        takeUntilDestroyed()
      )
      .subscribe((res) => {
        if (res != null) {
          this.countCache.set(res.cacheKey, res.count);
          this.fetchedCount.set(res.count);
        }
      });

    // Declarative single-book-by-ID query (automatic cancellation via switchMap)
    toObservable(this.singleIdQueryKey)
      .pipe(
        switchMap((query) => {
          if (query == null) {
            this.singleBookState.set({
              status: 'idle',
              book: null,
              elapsedMs: 0,
              error: '',
            });
            return EMPTY;
          }
          const startedAt = performance.now();
          this.singleBookState.set({
            status: 'loading',
            book: null,
            elapsedMs: 0,
            error: '',
          });
          return this.api.fetchBookById$(query.id).pipe(
            map(
              (book): SingleBookState => ({
                status: 'success',
                book,
                elapsedMs: Math.round(performance.now() - startedAt),
                error: '',
              })
            ),
            catchError((err: unknown) => {
              const is404 =
                err instanceof HttpErrorResponse && err.status === 404;
              const error = is404
                ? `No book found with ID ${query.id}.`
                : `Could not load book #${query.id} (${formatApiError(err)}).`;
              return of<SingleBookState>({
                status: 'error',
                book: null,
                elapsedMs: Math.round(performance.now() - startedAt),
                error,
              });
            })
          );
        }),
        takeUntilDestroyed()
      )
      .subscribe((state) => this.singleBookState.set(state));

    // Step back automatically if current page becomes empty after a deletion
    effect(() => {
      const singleId = this.isSingleIdView();
      const streamActive = this.stream.streaming();
      const streamCancelled = this.stream.streamCancelled();
      const completedTick = this.stream.stats().completedTick;
      const size = this.pageSize();
      const page = this.currentPage();
      const streamedCount = this.stream.books().length;
      const total = this.totalCount();

      if (
        !singleId &&
        !streamActive &&
        !streamCancelled &&
        completedTick > 0 &&
        size > 0 &&
        page > 0 &&
        streamedCount === 0 &&
        total != null &&
        total > 0
      ) {
        const lastValidPage = Math.max(0, Math.ceil(total / size) - 1);
        if (lastValidPage !== page) {
          untracked(() => {
            this.currentPage.set(lastValidPage);
            this.triggerStream({ page: lastValidPage });
          });
        }
      }
    });
  }

  ngOnInit(): void {
    this.stream.startStream({
      title: '',
      author: '',
      genre: '',
      page: 0,
      size: 25,
      delayMs: 25,
    });
  }

  private triggerStream({
    mode = this.activeSearch().mode,
    query = this.activeSearch().query,
    genre = this.genreFilter(),
    page = this.currentPage(),
    size = this.pageSize(),
    delay = this.delayMs(),
    append = false,
    customOffset = null as number | null,
  } = {}): void {
    const trimmed = query.trim();
    this.actionError.set('');
    this.stream.clearStreamError();
    this.lastActionCall.set('');

    if (mode === 'id' && trimmed) {
      this.stream.resetStreamIdle();
      return;
    }

    this.stream.startStream({
      title: mode === 'title' ? trimmed : '',
      author: mode === 'author' ? trimmed : '',
      genre: genre.trim(),
      page,
      size,
      delayMs: delay,
      append,
      customOffset,
    });
  }

  private refreshAfterMutation(): void {
    this.countCache.clear();
    this.refreshTick.update((t) => t + 1);
    if (this.isSingleIdView()) {
      this.singleIdRefetchTick.update((t) => t + 1);
    } else {
      this.triggerStream();
    }
  }

  handleSearchSubmit(): void {
    const mode = this.searchMode();
    const trimmed = this.searchQuery().trim();
    const prevActive = this.activeSearch();

    this.activeSearch.set({ mode, query: trimmed });
    this.currentPage.set(0);
    this.statusMessage.set('');

    if (mode === 'id' && trimmed) {
      this.actionError.set('');
      this.stream.clearStreamError();
      this.lastActionCall.set('');
      this.stream.resetStreamIdle();
      if (prevActive.mode === 'id' && prevActive.query === trimmed) {
        this.singleIdRefetchTick.update((t) => t + 1);
      }
      return;
    }

    this.triggerStream({
      mode,
      query: trimmed,
      genre: this.genreFilter(),
      page: 0,
    });
  }

  handleResetSearch(): void {
    this.searchMode.set('title');
    this.searchQuery.set('');
    this.activeSearch.set({ mode: 'title', query: '' });
    this.genreFilter.set('');
    this.currentPage.set(0);
    this.statusMessage.set('');
    this.triggerStream({ mode: 'title', query: '', genre: '', page: 0 });
  }

  handleGenreChange(nextGenre: string): void {
    this.genreFilter.set(nextGenre);
    this.currentPage.set(0);
    this.statusMessage.set('');
    const currentMode = this.searchMode();
    const nextMode = currentMode === 'id' ? 'title' : this.activeSearch().mode;
    const nextQuery = currentMode === 'id' ? '' : this.activeSearch().query;
    if (currentMode === 'id') {
      this.searchMode.set('title');
      this.searchQuery.set('');
      this.activeSearch.set({ mode: 'title', query: '' });
    }
    this.triggerStream({
      mode: nextMode,
      query: nextQuery,
      genre: nextGenre,
      page: 0,
    });
  }

  handlePageChange(nextPage: number): void {
    if (nextPage < 0 || nextPage >= this.totalPages()) return;
    this.currentPage.set(nextPage);
    this.statusMessage.set('');
    this.triggerStream({ page: nextPage });
  }

  handlePageSizeChange(nextSize: number): void {
    this.pageSize.set(nextSize);
    this.currentPage.set(0);
    this.statusMessage.set('');
    this.triggerStream({ page: 0, size: nextSize });
  }

  handleDelayChange(nextDelay: number): void {
    this.delayMs.set(nextDelay);
    this.statusMessage.set('');
    this.triggerStream({ delay: nextDelay });
  }

  handleResumeOrStreamMore(): void {
    if (this.remainingBooks() <= 0) return;
    this.statusMessage.set('');
    const size = this.pageSize();
    const nextOffset = this.nextStreamOffset();
    const batchSize = size > 0 ? size : 0;
    if (size > 0) {
      const coveredEndPage = Math.floor((nextOffset + size - 1) / size);
      this.currentPage.set(Math.min(this.totalPages() - 1, coveredEndPage));
    }
    this.triggerStream({
      size: batchSize,
      append: true,
      customOffset: nextOffset,
    });
  }

  handleRestream(): void {
    this.statusMessage.set('');
    if (this.isSingleIdView()) {
      this.actionError.set('');
      this.lastActionCall.set('');
      this.singleIdRefetchTick.update((t) => t + 1);
    } else {
      this.triggerStream();
    }
  }

  startCreate(): void {
    this.editingId.set(null);
    this.formData.set({ ...EMPTY_FORM });
    this.actionError.set('');
    this.statusMessage.set('');
  }

  startEdit(book: Book): void {
    this.editingId.set(book.id);
    this.formData.set({
      title: book.title ?? '',
      author: book.author ?? '',
      genre: book.genre ?? '',
      publishedDate: book.publishedDate ?? '',
    });
    this.actionError.set('');
    this.statusMessage.set('');
  }

  handleFormSubmit(): void {
    const id = this.editingId();
    const data = this.formData();
    const payload: BookPayload = {
      title: data.title.trim(),
      author: data.author.trim(),
      genre: data.genre.trim(),
      publishedDate: data.publishedDate,
    };

    this.saving.set(true);
    this.actionError.set('');
    this.statusMessage.set('');
    this.lastActionCall.set(id != null ? `PUT /books/${id}` : 'POST /books');

    const save$ =
      id != null
        ? this.api.updateBook$(id, payload)
        : this.api.createBook$(payload);

    save$
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.statusMessage.set(
            id != null
              ? `Updated "${saved.title}" (#${saved.id}).`
              : `Added "${saved.title}" (#${saved.id}).`
          );
          this.editingId.set(null);
          this.formData.set({ ...EMPTY_FORM });
          this.refreshAfterMutation();
        },
        error: (err: unknown) => {
          this.actionError.set(`Save failed (${formatApiError(err)}).`);
        },
      });
  }

  handleDelete(book: Book): void {
    const confirmed = window.confirm(
      `Delete "${book.title}" by ${book.author} (#${book.id})?`
    );
    if (!confirmed) return;

    this.actionError.set('');
    this.statusMessage.set('');
    this.lastActionCall.set(`DELETE /books/${book.id}`);

    this.api.deleteBook$(book.id).subscribe({
      next: () => {
        if (this.editingId() === book.id) {
          this.editingId.set(null);
          this.formData.set({ ...EMPTY_FORM });
        }
        this.statusMessage.set(`Deleted "${book.title}" (#${book.id}).`);
        this.refreshAfterMutation();
      },
      error: (err: unknown) => {
        this.actionError.set(`Delete failed (${formatApiError(err)}).`);
      },
    });
  }
}
