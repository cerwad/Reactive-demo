package com.example.reactivedemo;

import java.time.LocalDate;
import java.util.List;

import com.example.reactivedemo.book.Book;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webtestclient.autoconfigure.AutoConfigureWebTestClient;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.test.web.reactive.server.FluxExchangeResult;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.test.StepVerifier;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureWebTestClient
class ReactiveDemoApplicationTests {

	@Autowired
	private WebTestClient webTestClient;

	@Test
	void shouldFetchAndPersistBooksInMemoryDatabase() {
		webTestClient.get()
				.uri("/books")
				.accept(MediaType.APPLICATION_JSON)
				.exchange()
				.expectStatus().isOk()
				.expectBodyList(Book.class)
				.hasSize(205);

		Book newBook = new Book("The Gods Themselves", "Isaac Asimov", "Science Fiction", LocalDate.of(1972, 5, 1));

		Book created = webTestClient.post()
				.uri("/books")
				.contentType(MediaType.APPLICATION_JSON)
				.bodyValue(newBook)
				.exchange()
				.expectStatus().isCreated()
				.expectBody(Book.class)
				.returnResult()
				.getResponseBody();

		assertThat(created).isNotNull();
		assertThat(created.id()).isNotNull();
		assertThat(created.title()).isEqualTo("The Gods Themselves");

		webTestClient.get()
				.uri("/books/" + created.id())
				.exchange()
				.expectStatus().isOk()
				.expectBody(Book.class)
				.isEqualTo(created);

		webTestClient.delete()
				.uri("/books/" + created.id())
				.exchange()
				.expectStatus().isNoContent();
	}

	@Test
	void shouldStreamPaginatedBooksCountAndGenresEndToEnd() {
		webTestClient.get()
				.uri("/books/count")
				.accept(MediaType.APPLICATION_JSON)
				.exchange()
				.expectStatus().isOk()
				.expectBody()
				.jsonPath("$.count").isEqualTo(205);

		webTestClient.get()
				.uri("/books/genres")
				.accept(MediaType.APPLICATION_JSON)
				.exchange()
				.expectStatus().isOk()
				.expectBody(new ParameterizedTypeReference<List<String>>() {
				})
				.value(genres -> assertThat(genres)
						.hasSize(12)
						.contains("Science Fiction", "Fantasy", "Software Engineering"));

		FluxExchangeResult<Book> streamResult = webTestClient.get()
				.uri("/books/stream?page=1&size=15")
				.accept(MediaType.APPLICATION_NDJSON)
				.exchange()
				.expectStatus().isOk()
				.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_NDJSON)
				.returnResult(Book.class);

		StepVerifier.create(streamResult.getResponseBody().collectList())
				.assertNext((List<Book> pageBooks) -> {
					assertThat(pageBooks).hasSize(15);
					assertThat(pageBooks.getFirst().id()).isEqualTo(16L);
					assertThat(pageBooks.getLast().id()).isEqualTo(30L);
				})
				.verifyComplete();
	}

}
