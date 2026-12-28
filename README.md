# Reactive Demo — Books Manager

A full-stack demo application showcasing **reactive, non-blocking web programming** with **Spring Boot WebFlux** and **Spring Data R2DBC**, paired with a **React + Vite** web interface to interactively explore and test the API.

---

## Purpose of the Application

This project demonstrates how to build and test an end-to-end reactive REST service in Java:

* **Reactive Backend (`src/`)** — Built with **Spring Boot 4 (WebFlux)**, **Project Reactor** (`Mono` / `Flux`), **Spring Data R2DBC**, and an in-memory **H2** database running on **Java 25**. On startup, the database schema (`schema.sql`) and sample book catalog (`data.sql`) are initialized automatically without blocking threads.
* **React Web App (`frontend/`)** — A lightweight single-page UI built with **React 19** and **Vite** that acts as an interactive client and test bench for the `/books` reactive endpoints, displaying the exact HTTP request sent for every operation.

---

## What You Can Do With It

Using the web interface (or by calling the REST API directly), you can:

1. **Display the book catalog** — Browse all books stored in the reactive database with their ID, title, author, genre badge, and publication date.
2. **Search and filter books**:
   * **By Title** — Case-insensitive substring search (`GET /books?title=...`).
   * **By Author** — Case-insensitive author match (`GET /books?author=...`).
   * **By Genre** — Filter books by genre (`GET /books?genre=...`), alone or combined with title/author search.
   * **By Book ID** — Fetch a single book directly (`GET /books/{id}`).
3. **Add new books** — Fill out the side form to create a new book (`POST /books`), with genre autocomplete suggestions from existing entries.
4. **Modify existing books** — Click **Edit** on any book row to load its details into the form and save updates (`PUT /books/{id}`).
5. **Delete books** — Remove a book from the catalog (`DELETE /books/{id}`).
6. **Inspect API calls live** — Watch the **Last call** indicator in the top-right header to see which REST endpoint was triggered.

### REST API Summary

| Method   | Endpoint                                      | Description                                      |
| -------- | --------------------------------------------- | ------------------------------------------------ |
| `GET`    | `/books`                                      | List all books (optional `title`, `author`, `genre` query params) |
| `GET`    | `/books/{id}`                                 | Get a single book by ID (`404` if not found)     |
| `POST`   | `/books`                                      | Create a new book                                |
| `PUT`    | `/books/{id}`                                 | Update an existing book (`404` if not found)     |
| `DELETE` | `/books/{id}`                                 | Delete a book by ID                              |

---

## Prerequisites

* **Java 25** (configured via Gradle Java toolchains)
* **Node.js** (v20+) and **npm**

---

## How to Launch

### 1. Launch Both Backend and Frontend at Once (Recommended)

Use the `runAll` Gradle task to build and start the Spring Boot backend first, wait until `http://localhost:8080/books` is ready, and then automatically start the React Vite dev server:

```bash
./gradlew runAll
```

* **Frontend UI:** http://localhost:5173
* **Backend API:** http://localhost:8080/books

Logs from both servers stream into the same terminal prefixed with `[backend]` and `[frontend]`. Press `Ctrl+C` to stop both servers cleanly.

---

### 2. Launch Only the Backend

To start only the Spring Boot WebFlux server on port `8080`:

```bash
./gradlew bootRun
```

You can test it directly at http://localhost:8080/books.

---

### 3. Launch Only the Frontend

If the backend is already running (for example from your IDE or `./gradlew bootRun`), you can start the React dev server on port `5173` either via Gradle:

```bash
./gradlew frontendRun
```

Or directly with `npm`:

```bash
npm --prefix frontend install
npm --prefix frontend run dev
```

Vite automatically proxies `/books` requests from `http://localhost:5173` to `http://localhost:8080`, avoiding CORS issues during local development.

---

## Running Tests & Production Frontend Build

Run the reactive backend unit and R2DBC repository tests:

```bash
./gradlew test
```

Build the production frontend bundle into `frontend/dist/`:

```bash
npm --prefix frontend run build
```
