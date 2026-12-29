import { Component, computed, input, output } from '@angular/core';
import { Book } from '../../models/book.model';

type PageItem = number | 'ellipsis-start' | 'ellipsis-end';

function buildPageNumbers(currentPage: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const pages: PageItem[] = [0];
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

@Component({
  selector: 'app-books-table',
  templateUrl: './books-table.component.html',
  styles: [':host { display: contents; }'],
})
export class BooksTableComponent {
  readonly books = input.required<Book[]>();
  readonly totalCount = input.required<number | null>();
  readonly isSingleIdView = input.required<boolean>();
  readonly pageSize = input.required<number>();
  readonly currentPage = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly streaming = input.required<boolean>();
  readonly editingId = input.required<number | null>();
  readonly rangeLabel = input.required<string>();
  readonly remainingBooks = input.required<number>();

  readonly startEdit = output<Book>();
  readonly deleteBook = output<Book>();
  readonly pageChange = output<number>();
  readonly streamMore = output<void>();

  readonly pageItems = computed(() =>
    buildPageNumbers(this.currentPage(), this.totalPages())
  );

  readonly nextBatchCount = computed(() => {
    const size = this.pageSize();
    const remaining = this.remainingBooks();
    return size > 0 ? Math.min(size, remaining) : remaining;
  });

  isEllipsis(item: PageItem): item is 'ellipsis-start' | 'ellipsis-end' {
    return typeof item === 'string';
  }
}
