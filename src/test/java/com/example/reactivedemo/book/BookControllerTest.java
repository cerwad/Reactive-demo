package com.example.reactivedemo.book;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webflux.test.autoconfigure.WebFluxTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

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
		when(bookService.findById(99L)).thenReturn(Mono.empty());

		webTestClient.get()
				.uri("/books/99")
				.exchange()
				.expectStatus().isNotFound();
	}

	@Test
	void shouldCreateBook() {
		Book request = new Book("Neuromancer", "William Gibson", "Cyberpunk", LocalDate.of(1984, 7, 1));
		Book saved = new Book(6L, "Neuromancer", "William Gibson", "Cyberpunk", LocalDate.of(1984, 7, 1));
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
