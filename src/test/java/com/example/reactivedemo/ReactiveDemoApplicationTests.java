package com.example.reactivedemo;

import java.time.LocalDate;

import com.example.reactivedemo.book.Book;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webtestclient.autoconfigure.AutoConfigureWebTestClient;
import org.springframework.http.MediaType;
import org.springframework.test.web.reactive.server.WebTestClient;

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
				.hasSize(5);

		Book newBook = new Book("Project Hail Mary", "Andy Weir", "Science Fiction", LocalDate.of(2021, 5, 4));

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
		assertThat(created.title()).isEqualTo("Project Hail Mary");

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

}
