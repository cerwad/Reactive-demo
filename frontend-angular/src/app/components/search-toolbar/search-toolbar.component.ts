import { Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SearchMode, StreamStats } from '../../models/book.model';

interface SelectOption {
  value: number;
  label: string;
}

const PAGE_SIZE_OPTIONS: SelectOption[] = [
  { value: 10, label: '10 / stream page' },
  { value: 25, label: '25 / stream page' },
  { value: 50, label: '50 / stream page' },
  { value: 100, label: '100 / stream page' },
  { value: 0, label: 'All (stream entire catalog)' },
];

const DELAY_OPTIONS: SelectOption[] = [
  { value: 0, label: '0 ms (Max speed)' },
  { value: 15, label: '15 ms / book' },
  { value: 25, label: '25 ms / book' },
  { value: 60, label: '60 ms / book' },
  { value: 120, label: '120 ms / book' },
];

@Component({
  selector: 'app-search-toolbar',
  imports: [FormsModule],
  templateUrl: './search-toolbar.component.html',
  styles: [':host { display: contents; }'],
})
export class SearchToolbarComponent {
  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  readonly delayOptions = DELAY_OPTIONS;

  readonly searchMode = input.required<SearchMode>();
  readonly searchQuery = input.required<string>();
  readonly genreFilter = input.required<string>();
  readonly knownGenres = input.required<string[]>();
  readonly pageSize = input.required<number>();
  readonly delayMs = input.required<number>();
  readonly isSingleIdView = input.required<boolean>();
  readonly streaming = input.required<boolean>();
  readonly streamCancelled = input.required<boolean>();
  readonly remainingBooks = input.required<number>();
  readonly streamStats = input.required<StreamStats>();
  readonly booksCount = input.required<number>();
  readonly totalCount = input.required<number | null>();
  readonly rangeLabel = input.required<string>();
  readonly progressPercent = input.required<number>();

  readonly searchModeChange = output<SearchMode>();
  readonly searchQueryChange = output<string>();
  readonly genreChange = output<string>();
  readonly searchSubmit = output<void>();
  readonly resetSearch = output<void>();
  readonly pageSizeChange = output<number>();
  readonly delayChange = output<number>();
  readonly stopStream = output<void>();
  readonly resumeOrStreamMore = output<void>();
  readonly restream = output<void>();

  readonly searchPlaceholder = computed(() => {
    const mode = this.searchMode();
    if (mode === 'title') return 'Search by title (e.g. Foundation)...';
    if (mode === 'author') return 'Search by author (e.g. Asimov, Orwell)...';
    return 'Enter book ID (e.g. 1)...';
  });

  readonly resumeBatchCount = computed(() => {
    const size = this.pageSize();
    const remaining = this.remainingBooks();
    return size > 0 ? Math.min(size, remaining) : remaining;
  });

  readonly dotClass = computed(() => {
    if (this.streaming()) return 'status-dot dot-streaming';
    if (this.streamCancelled()) return 'status-dot dot-cancelled';
    return 'status-dot dot-complete';
  });

  readonly fillClass = computed(() => {
    if (this.streaming()) return 'progress-fill fill-streaming';
    if (this.streamCancelled()) return 'progress-fill fill-cancelled';
    return 'progress-fill fill-complete';
  });

  onQueryInput(value: string | number | null): void {
    this.searchQueryChange.emit(value == null ? '' : String(value));
  }
}
