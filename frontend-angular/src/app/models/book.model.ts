export interface Book {
  id: number;
  title: string;
  author: string;
  genre: string;
  publishedDate: string;
}

export interface BookPayload {
  title: string;
  author: string;
  genre: string;
  publishedDate: string;
}

export interface BookCountResponse {
  count: number;
}

export type SearchMode = 'title' | 'author' | 'id';

export interface BookFilters {
  title?: string;
  author?: string;
  genre?: string;
}

export interface StreamParams extends BookFilters {
  page?: number;
  size?: number;
  offset?: number;
  delayMs?: number;
}

export interface StreamStats {
  received: number;
  expected: number | null;
  elapsedMs: number;
}
