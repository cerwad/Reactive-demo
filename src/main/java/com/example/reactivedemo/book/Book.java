package com.example.reactivedemo.book;

import java.time.LocalDate;

import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.PersistenceCreator;
import org.springframework.data.relational.core.mapping.Table;

@Table("BOOKS")
public record Book(
		@Id Long id,
		String title,
		String author,
		String genre,
		LocalDate publishedDate
) {

	@PersistenceCreator
	public Book {
	}

	public Book(String title, String author, String genre, LocalDate publishedDate) {
		this(null, title, author, genre, publishedDate);
	}

}
