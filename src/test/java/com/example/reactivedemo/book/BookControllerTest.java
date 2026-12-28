package com.example.reactivedemo.book;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webflux.test.autoconfigure.WebFluxTest;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.FluxExchangeResult;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@WebFluxTest(BookController.class)
class BookControllerTest {

	@Autowired
	private WebTestClient webTestClient;

	@MockitoBean
	private BookService bookService;

	@Test
	void shouldReturnListOfBooks() {
		Book dune = new Book(1L, "Dune", "Frank Herbert", "Science Fiction", LocalDate.of(1965, 8, 1));
		Book book1984 = new Book(2L, "1984", "George Orwell", "Dystopian", LocalDate.of(1949, 6, 8));
		when(bookService.findAll()).thenReturn(Flux.just(dune, book1984));

		webTestClient.get()
				.uri("/books")
				.accept(MediaType.APPLICATION_JSON)
				.exchange()
				.expectStatus().isOk()
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_JSON)
				.expectBodyList(Book.class)
				.hasSize(2)
				.contains(dune, book1984);
	}

	@Test
	void shouldStreamPaginatedBooksAsNdjson() {
		Book dune = new Book(1L, "Dune", "Frank Herbert", "Science Fiction", LocalDate.of(1965, 8, 1));
		Book book1984 = new Book(2L, "1984", "George Orwell", "Dystopian", LocalDate.of(1949, 6, 8));
		when(bookService.streamBooks(null, null, null, 0, 2, null, 10L))
				.thenReturn(Flux.just(dune, book1984));

		FluxExchangeResult<Book> result = webTestClient.get()
				.uri("/books/stream?page=0&size=2&delayMs=10")
				.accept(MediaType.APPLICATION_NDJSON)
				.exchange()
				.expectStatus().isOk()
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_NDJSON)
				.expectHeader().cacheControl(org.springframework.http.CacheControl.noCache())
				.returnResult(Book.class);

		StepVerifier.create(result.getResponseBody())
				.expectNext(dune, book1984)
				.verifyComplete();
	}

	@Test
	void shouldStreamBooksAsServerSentEvents() {
		Book foundation = new Book(6L, "Foundation", "Isaac Asimov", "Science Fiction", LocalDate.of(1951, 5, 1));
		when(bookService.streamBooks(null, null, "Science Fiction", null, 5, 10, 0L))
				.thenReturn(Flux.just(foundation));

		FluxExchangeResult<Book> result = webTestClient.get()
				.uri("/books/stream?genre=Science Fiction&offset=10&size=5")
				.accept(MediaType.TEXT_EVENT_STREAM)
				.exchange()
				.expectStatus().isOk()
				.expectHeader().contentTypeCompatibleWith(MediaType.TEXT_EVENT_STREAM)
				.returnResult(Book.class);

		StepVerifier.create(result.getResponseBody())
				.expectNext(foundation)
				.verifyComplete();
	}

	@Test
	void shouldReturnMatchingBookCount() {
		when(bookService.countMatching(null, null, "Fantasy")).thenReturn(Mono.just(25L));

		webTestClient.get()
				.uri("/books/count?genre=Fantasy")
				.accept(MediaType.APPLICATION_JSON)
				.exchange()
				.expectStatus().isOk()
				.expectBody()
				.jsonPath("$.count").isEqualTo(25);
	}

	@Test
	void shouldReturnDistinctGenres() {
		when(bookService.findAllGenres()).thenReturn(Flux.just("Fantasy", "Science Fiction"));

		webTestClient.get()
				.uri("/books/genres")
				.accept(MediaType.APPLICATION_JSON)
				.exchange()
				.expectStatus().isOk()
				.expectBody(new ParameterizedTypeReference<List<String>>() {
				})
				.isEqualTo(List.of("Fantasy", "Science Fiction"));
	}

	@Test
	void shouldReturnBookById() {
		Book dune = new Book(1L, "Dune", "Frank Herbert", "Science Fiction", LocalDate.of(1965, 8, 1));
		when(bookService.findById(1L)).thenReturn(Mono.just(dune));

		webTestClient.get()
				.uri("/books/1")
				.accept(MediaType.APPLICATION_JSON)
				.exchange()
				.expectStatus().isOk()
				.expectBody(Book.class)
				.isEqualTo(dune);
	}

	@Test
	void shouldReturnNotFoundWhenBookDoesNotExist() {
		when(bookService.findById(999L)).thenReturn(Mono.empty());

		webTestClient.get()
				.uri("/books/999")
				.exchange()
				.expectStatus().isNotFound();
	}

	@Test
	void shouldCreateBook() {
		Book request = new Book("The Gods Themselves", "Isaac Asimov", "Science Fiction", LocalDate.of(1972, 5, 1));
		Book saved = new Book(206L, "The Gods Themselves", "Isaac Asimov", "Science Fiction", LocalDate.of(1972, 5, 1));
		when(bookService.create(any(Book.class))).thenReturn(Mono.just(saved));

		webTestClient.post()
				.uri("/books")
				.contentType(MediaType.APPLICATION_JSON)
				.bodyValue(request)
				.exchange()
				.expectStatus().isCreated()
				.expectBody(Book.class)
				.isEqualTo(saved);
	}

	@Test
	void shouldSearchBooksByTitleAndGenre() {
		Book dune = new Book(1L, "Dune", "Frank Herbert", "Science Fiction", LocalDate.of(1965, 8, 1));
		when(bookService.search("Dune", null, "Science Fiction")).thenReturn(Flux.just(dune));

		webTestClient.get()
				.uri("/books?title=Dune&genre=Science Fiction")
				.accept(MediaType.APPLICATION_JSON)
				.exchange()
				.expectStatus().isOk()
				.expectBodyList(Book.class)
				.hasSize(1)
				.contains(dune);
	}

}
