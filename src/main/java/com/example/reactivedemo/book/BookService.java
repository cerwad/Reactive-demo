package com.example.reactivedemo.book;

import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

@Service
public class BookService {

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

}
