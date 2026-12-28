package com.example.reactivedemo.book;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpResponse;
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
			@RequestParam(required = false) String author,
			@RequestParam(required = false) Integer page,
			@RequestParam(required = false) Integer size,
			@RequestParam(required = false) Integer offset) {
		if (page != null || size != null || offset != null) {
			return bookService.streamBooks(title, author, genre, page, size, offset, 0L);
		}
		if (StringUtils.hasText(title) || StringUtils.hasText(author)) {
			return bookService.search(title, author, genre);
		}
		if (StringUtils.hasText(genre)) {
			return bookService.findByGenre(genre);
		}
		return bookService.findAll();
	}

	@GetMapping(
			value = "/stream",
			produces = { MediaType.APPLICATION_NDJSON_VALUE, MediaType.TEXT_EVENT_STREAM_VALUE }
	)
	public Flux<Book> streamBooks(
			@RequestParam(required = false) String genre,
			@RequestParam(required = false) String title,
			@RequestParam(required = false) String author,
			@RequestParam(required = false) Integer page,
			@RequestParam(required = false) Integer size,
			@RequestParam(required = false) Integer offset,
			@RequestParam(required = false, defaultValue = "0") Long delayMs,
			ServerHttpResponse response) {
		response.getHeaders().setCacheControl("no-cache");
		response.getHeaders().add("X-Accel-Buffering", "no");
		return bookService.streamBooks(title, author, genre, page, size, offset, delayMs);
	}

	@GetMapping("/count")
	public Mono<BookCountResponse> countBooks(
			@RequestParam(required = false) String genre,
			@RequestParam(required = false) String title,
			@RequestParam(required = false) String author) {
		return bookService.countMatching(title, author, genre)
				.map(BookCountResponse::new);
	}

	@GetMapping("/genres")
	public Mono<List<String>> getGenres() {
		return bookService.findAllGenres().collectList();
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
