package com.example.reactivedemo.book;

import java.time.Duration;

import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

@Service
public class BookService {

	private static final long MAX_STREAM_DELAY_MS = 1_000L;

	private final BookRepository bookRepository;

	public BookService(BookRepository bookRepository) {
		this.bookRepository = bookRepository;
	}

	public Flux<Book> findAll() {
		return bookRepository.findAll();
	}

	public Flux<Book> findByGenre(String genre) {
		return bookRepository.findByGenreIgnoreCase(genre);
	}

	public Flux<Book> findByAuthor(String author) {
		return bookRepository.findByAuthorIgnoreCase(author);
	}

	public Flux<Book> findByTitle(String title) {
		return bookRepository.findByTitleContainingIgnoreCase(title);
	}

	public Flux<Book> search(String title, String author, String genre) {
		return bookRepository.findMatching(normalize(title), normalize(author), normalize(genre));
	}

	public Flux<Book> streamBooks(
			String title,
			String author,
			String genre,
			Integer page,
			Integer size,
			Integer offset,
			Long delayMs) {
		String normTitle = normalize(title);
		String normAuthor = normalize(author);
		String normGenre = normalize(genre);

		int resolvedOffset = 0;
		if (offset != null && offset > 0) {
			resolvedOffset = offset;
		} else if (page != null && page > 0 && size != null && size > 0) {
			resolvedOffset = page * size;
		}

		Flux<Book> stream;
		if (size != null && size > 0) {
			stream = bookRepository.findMatchingPage(normTitle, normAuthor, normGenre, size, resolvedOffset);
		} else if (resolvedOffset > 0) {
			stream = bookRepository.findMatchingPage(
					normTitle, normAuthor, normGenre, Integer.MAX_VALUE, resolvedOffset);
		} else {
			stream = bookRepository.findMatching(normTitle, normAuthor, normGenre);
		}

		long safeDelay = delayMs == null ? 0L : Math.clamp(delayMs, 0L, MAX_STREAM_DELAY_MS);
		if (safeDelay > 0L) {
			stream = stream.delayElements(Duration.ofMillis(safeDelay));
		}
		return stream;
	}

	public Mono<Long> countMatching(String title, String author, String genre) {
		return bookRepository.countMatching(normalize(title), normalize(author), normalize(genre));
	}

	public Flux<String> findAllGenres() {
		return bookRepository.findDistinctGenres();
	}

	public Mono<Book> findById(Long id) {
		return bookRepository.findById(id);
	}

	public Mono<Book> create(Book book) {
		Book toSave = new Book(null, book.title(), book.author(), book.genre(), book.publishedDate());
		return bookRepository.save(toSave);
	}

	public Mono<Book> update(Long id, Book book) {
		return bookRepository.findById(id)
				.flatMap(existing -> bookRepository.save(
						new Book(existing.id(), book.title(), book.author(), book.genre(), book.publishedDate())
				));
	}

	public Mono<Void> deleteById(Long id) {
		return bookRepository.deleteById(id);
	}

	private static String normalize(String value) {
		return value == null ? "" : value.trim();
	}

}
