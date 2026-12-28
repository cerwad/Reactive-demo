package com.example.reactivedemo.book;

import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;

public interface BookRepository extends ReactiveCrudRepository<Book, Long> {

	Flux<Book> findByGenreIgnoreCase(String genre);

	Flux<Book> findByAuthorIgnoreCase(String author);

	Flux<Book> findByTitleContainingIgnoreCase(String title);

}
