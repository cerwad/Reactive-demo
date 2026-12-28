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
				.expectNextCount(205)
				.verifyComplete();
	}

	@Test
	void shouldFindBooksByGenreIgnoreCase() {
		StepVerifier.create(bookRepository.findByGenreIgnoreCase("science fiction").collectList())
				.assertNext(books -> {
					assertThat(books).hasSize(26);
					assertThat(books.getFirst().id()).isNotNull();
					assertThat(books.getFirst().title()).isEqualTo("Dune");
					assertThat(books.getFirst().author()).isEqualTo("Frank Herbert");
				})
				.verifyComplete();
	}

	@Test
	void shouldFindBooksByAuthorIgnoreCase() {
		StepVerifier.create(bookRepository.findByAuthorIgnoreCase("george orwell").collectList())
				.assertNext(books -> assertThat(books)
						.extracting(Book::title)
						.containsExactlyInAnyOrder("1984", "Animal Farm"))
				.verifyComplete();
	}

	@Test
	void shouldPaginateAndCountMatchingBooks() {
		StepVerifier.create(bookRepository.countMatching("", "", ""))
				.expectNext(205L)
				.verifyComplete();

		StepVerifier.create(bookRepository.findMatchingPage("", "", "", 20, 0).collectList())
				.assertNext(firstPage -> {
					assertThat(firstPage).hasSize(20);
					assertThat(firstPage.getFirst().id()).isEqualTo(1L);
					assertThat(firstPage.getFirst().title()).isEqualTo("Dune");
					assertThat(firstPage.getLast().id()).isEqualTo(20L);
				})
				.verifyComplete();

		StepVerifier.create(bookRepository.findMatchingPage("", "", "", 20, 200).collectList())
				.assertNext(lastPage -> {
					assertThat(lastPage).hasSize(5);
					assertThat(lastPage.getFirst().id()).isEqualTo(201L);
					assertThat(lastPage.getLast().id()).isEqualTo(205L);
				})
				.verifyComplete();
	}

	@Test
	void shouldFilterAndPaginateByAuthorAndGenre() {
		StepVerifier.create(bookRepository.countMatching("", "asimov", "Science Fiction"))
				.expectNext(5L)
				.verifyComplete();

		StepVerifier.create(bookRepository.findMatchingPage("", "asimov", "Science Fiction", 3, 0).collectList())
				.assertNext(books -> {
					assertThat(books).hasSize(3);
					assertThat(books).allSatisfy(book -> {
						assertThat(book.author()).isEqualTo("Isaac Asimov");
						assertThat(book.genre()).isEqualTo("Science Fiction");
					});
				})
				.verifyComplete();
	}

	@Test
	void shouldReturnSortedDistinctGenres() {
		StepVerifier.create(bookRepository.findDistinctGenres().collectList())
				.assertNext(genres -> {
					assertThat(genres).hasSize(12);
					assertThat(genres).isSorted();
					assertThat(genres).contains("Science Fiction", "Fantasy", "Software Engineering");
				})
				.verifyComplete();
	}

	@Test
	void shouldSaveAndAssignGeneratedId() {
		Book newBook = new Book(
				"The Gods Themselves",
				"Isaac Asimov",
				"Science Fiction",
				LocalDate.of(1972, 5, 1));

		Flux<Book> saveAndVerify = transactionalOperator.execute(status -> {
			status.setRollbackOnly();
			return bookRepository.save(newBook)
					.flatMap(saved -> bookRepository.findById(saved.id()));
		});

		StepVerifier.create(saveAndVerify)
				.assertNext(saved -> {
					assertThat(saved.id()).isNotNull();
					assertThat(saved.title()).isEqualTo("The Gods Themselves");
					assertThat(saved.author()).isEqualTo("Isaac Asimov");
					assertThat(saved.publishedDate()).isEqualTo(LocalDate.of(1972, 5, 1));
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
				.expectNext(204L)
				.verifyComplete();
	}

}
