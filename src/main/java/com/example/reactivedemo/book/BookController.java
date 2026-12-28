package com.example.reactivedemo.book;

import org.springframework.http.HttpStatus;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/books")
public class BookController {

	private final BookService bookService;

	public BookController(BookService bookService) {
		this.bookService = bookService;
	}

	@GetMapping
	public Flux<Book> getBooks(
			@RequestParam(required = false) String genre,
			@RequestParam(required = false) String title,
			@RequestParam(required = false) String author) {
		if (StringUtils.hasText(title) || StringUtils.hasText(author)) {
			return bookService.search(title, author, genre);
		}
		if (StringUtils.hasText(genre)) {
			return bookService.findByGenre(genre);
		}
		return bookService.findAll();
	}

	@GetMapping("/{id}")
	public Mono<Book> getBookById(@PathVariable Long id) {
		return bookService.findById(id)
				.switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "Book not found: " + id)));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public Mono<Book> createBook(@RequestBody Book book) {
		return bookService.create(book);
	}

	@PutMapping("/{id}")
	public Mono<Book> updateBook(@PathVariable Long id, @RequestBody Book book) {
		return bookService.update(id, book)
				.switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "Book not found: " + id)));
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public Mono<Void> deleteBook(@PathVariable Long id) {
		return bookService.deleteById(id);
	}

}
