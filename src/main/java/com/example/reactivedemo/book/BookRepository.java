package com.example.reactivedemo.book;

import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

public interface BookRepository extends ReactiveCrudRepository<Book, Long> {

	Flux<Book> findByGenreIgnoreCase(String genre);

	Flux<Book> findByAuthorIgnoreCase(String author);

	Flux<Book> findByTitleContainingIgnoreCase(String title);

	@Query("""
			SELECT id, title, author, genre, published_date
			FROM books
			WHERE (:title = '' OR LOWER(title) LIKE LOWER(CONCAT('%', :title, '%')))
			  AND (:author = '' OR LOWER(author) LIKE LOWER(CONCAT('%', :author, '%')))
			  AND (:genre = '' OR LOWER(genre) = LOWER(:genre))
			ORDER BY id ASC
			""")
	Flux<Book> findMatching(
			@Param("title") String title,
			@Param("author") String author,
			@Param("genre") String genre);

	@Query("""
			SELECT id, title, author, genre, published_date
			FROM books
			WHERE (:title = '' OR LOWER(title) LIKE LOWER(CONCAT('%', :title, '%')))
			  AND (:author = '' OR LOWER(author) LIKE LOWER(CONCAT('%', :author, '%')))
			  AND (:genre = '' OR LOWER(genre) = LOWER(:genre))
			ORDER BY id ASC
			LIMIT :limit OFFSET :offset
			""")
	Flux<Book> findMatchingPage(
			@Param("title") String title,
			@Param("author") String author,
			@Param("genre") String genre,
			@Param("limit") int limit,
			@Param("offset") int offset);

	@Query("""
			SELECT COUNT(*)
			FROM books
			WHERE (:title = '' OR LOWER(title) LIKE LOWER(CONCAT('%', :title, '%')))
			  AND (:author = '' OR LOWER(author) LIKE LOWER(CONCAT('%', :author, '%')))
			  AND (:genre = '' OR LOWER(genre) = LOWER(:genre))
			""")
	Mono<Long> countMatching(
			@Param("title") String title,
			@Param("author") String author,
			@Param("genre") String genre);

	@Query("SELECT DISTINCT genre FROM books ORDER BY genre ASC")
	Flux<String> findDistinctGenres();

}
