package com.example.reactivedemo.book;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.r2dbc.test.autoconfigure.DataR2dbcTest;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Flux;
import reactor.test.StepVerifier;

import static org.assertj.core.api.Assertions.assertThat;

@DataR2dbcTest
class BookRepositoryTest {

	@Autowired
	private BookRepository bookRepository;

	@Autowired
	private TransactionalOperator transactionalOperator;

	@Test
	void shouldLoadInitialBooksFromInMemoryDatabase() {
		StepVerifier.create(bookRepository.findAll())
				.expectNextCount(5)
				.verifyComplete();
	}

	@Test
	void shouldFindBooksByGenreIgnoreCase() {
		StepVerifier.create(bookRepository.findByGenreIgnoreCase("science fiction"))
				.assertNext(book -> {
					assertThat(book.id()).isNotNull();
					assertThat(book.title()).isEqualTo("Dune");
					assertThat(book.author()).isEqualTo("Frank Herbert");
				})
				.verifyComplete();
	}

	@Test
	void shouldFindBooksByAuthorIgnoreCase() {
		StepVerifier.create(bookRepository.findByAuthorIgnoreCase("george orwell"))
				.assertNext(book -> assertThat(book.title()).isEqualTo("1984"))
				.verifyComplete();
	}

	@Test
	void shouldSaveAndAssignGeneratedId() {
		Book newBook = new Book("Foundation", "Isaac Asimov", "Science Fiction", LocalDate.of(1951, 5, 1));

		Flux<Book> saveAndVerify = transactionalOperator.execute(status -> {
			status.setRollbackOnly();
			return bookRepository.save(newBook)
					.flatMap(saved -> bookRepository.findById(saved.id()));
		});

		StepVerifier.create(saveAndVerify)
				.assertNext(saved -> {
					assertThat(saved.id()).isNotNull();
					assertThat(saved.title()).isEqualTo("Foundation");
					assertThat(saved.author()).isEqualTo("Isaac Asimov");
					assertThat(saved.publishedDate()).isEqualTo(LocalDate.of(1951, 5, 1));
				})
				.verifyComplete();
	}

	@Test
	void shouldDeleteBook() {
		Flux<Long> deleteAndCount = transactionalOperator.execute(status -> {
			status.setRollbackOnly();
			return bookRepository.findByTitleContainingIgnoreCase("Hobbit")
					.next()
					.flatMap(book -> bookRepository.deleteById(book.id()))
					.then(bookRepository.count());
		});

		StepVerifier.create(deleteAndCount)
				.expectNext(4L)
				.verifyComplete();
	}

}
