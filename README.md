# Reactive Demo — Books Manager

A full-stack demo application showcasing **reactive, non-blocking web programming** with **Spring Boot WebFlux** and **Spring Data R2DBC**, paired with three interchangeable web interfaces (**Vanilla React + Vite**, **RxJS + TanStack Query React**, and **Angular + RxJS + Signals**) to interactively explore live **NDJSON streaming** and reactive pagination across a 205-book catalog.

---

## Purpose of the Application

This project demonstrates how to build and test an end-to-end reactive REST & streaming service in Java:

* **Reactive Backend (`src/`)** — Built with **Spring Boot 4 (WebFlux)**, **Project Reactor** (`Mono` / `Flux`), **Spring Data R2DBC**, and an in-memory **H2** database running on **Java 25**. On startup, the database schema (`schema.sql`) and a catalog of **205 real books** across 12 genres (`data.sql`) are initialized automatically without blocking threads.
* **Vanilla React Web App (`frontend/`, port `5173`)** — Zero-library React 19 + Vite UI that consumes `/books/stream` manually via the low-level Fetch `ReadableStream` API (`TextDecoder`, line buffering, `AbortController`, and request-ID concurrency refs).
* **Library-Powered Reactive Web App (`frontend-reactive/`, port `5174`)** — The exact same React 19 + Vite UI built declaratively with **`rxjs`** (`Observable`, `switchMap`, `bufferTime`, `takeWhile`), **`@tanstack/react-query`** (`useQuery`, `useMutation`, cache invalidation), **`ndjson-readablestream`**, and **`ky`**, eliminating manual stream parsing and concurrency boilerplate.
* **Angular Web App (`frontend-angular/`, port `4200`)** — The exact same UI built natively with **Angular**, **RxJS** (`Observable`, `Subject`, `switchMap`, `bufferTime`, `takeWhile`), **Angular Signals** (`signal`, `computed`, `effect`, `toObservable`), and **`HttpClient`** (`withFetch`), consuming `/books/stream` via `ReadableStream` + `AbortController`.

---

## What You Can Do With It

Using the web interface (or by calling the endpoints directly), you can:

1. **Stream the 205-book catalog live** — Watch books arrive progressively over `application/x-ndjson` (`GET /books/stream`), with configurable per-item reactive pacing (`0 ms` max speed up to `120 ms / book`) powered by `Flux.delayElements(...)`.
2. **Navigate via reactive pagination & progressive streaming**:
   * **Streamed Pages (`page` & `size`)** — Stream fixed-size slices (`10`, `25`, `50`, `100` per page) backed by non-blocking SQL `LIMIT` / `OFFSET` queries in R2DBC, or select **All** to stream the entire catalog in one continuous `Flux`.
   * **Progressive "+ Stream Next N"** — Append the next batch of books directly onto the table via `offset` streaming without clearing existing rows.
   * **Cancel & Resume in-flight streams** — Click **Stop Stream** to abort the HTTP stream (`AbortController`), cancelling the upstream Reactor `Flux` subscription, then click **Resume Stream** to continue streaming from the exact offset where you stopped.
3. **Search and filter books reactively**:
   * **By Title** — Case-insensitive substring search (`title=...`).
   * **By Author** — Case-insensitive substring search (`author=...`).
   * **By Genre** — Filter across all 12 genres (`genre=...`), alone or combined with title/author search.
   * **By Book ID** — Fetch a single book directly (`GET /books/{id}`).
4. **Add, edit, and delete books** — Create (`POST /books`), update (`PUT /books/{id}`), or remove (`DELETE /books/{id}`) books and re-stream the active view.
5. **Inspect API calls live** — Watch the **Last call** indicator in the top-right header to see the exact REST or NDJSON streaming endpoint triggered.

### REST & Streaming API Summary

| Method   | Endpoint         | Description                                                                                              |
| -------- | ---------------- | -------------------------------------------------------------------------------------------------------- |
| `GET`    | `/books/stream`  | Stream books as `application/x-ndjson` or `text/event-stream` (`title`, `author`, `genre`, `page`, `size`, `offset`, `delayMs`) |
| `GET`    | `/books/count`   | Reactive total count `{ "count": N }` matching optional `title`, `author`, `genre` filters               |
| `GET`    | `/books/genres`  | Sorted list of all distinct genres in the catalog                                                        |
| `GET`    | `/books`         | List books as `application/json` (optional `title`, `author`, `genre`, `page`, `size`, `offset`)         |
| `GET`    | `/books/{id}`    | Get a single book by ID (`404` if not found)                                                             |
| `POST`   | `/books`         | Create a new book                                                                                        |
| `PUT`    | `/books/{id}`    | Update an existing book (`404` if not found)                                                             |
| `DELETE` | `/books/{id}`    | Delete a book by ID                                                                                      |

Example CLI stream test with `curl`:

```bash
curl -N -H "Accept: application/x-ndjson" "http://localhost:8080/books/stream?size=10&delayMs=100"
```

---

## Prerequisites

* **Java 25** (configured via Gradle Java toolchains)
* **Node.js** (v20+) and **npm**

---

## How to Launch

### 1. Launch Both Backend and Frontend at Once (Recommended)

Use `runAll` (vanilla Fetch/ReadableStream React frontend on port `5173`), `runAllReactive` (RxJS + TanStack Query React frontend on port `5174`), or `runAllAngular` (Angular + RxJS + Signals frontend on port `4200`) to build and start the Spring Boot backend first, wait until `http://localhost:8080/books` is ready, and then automatically start the chosen frontend dev server:

```bash
# Vanilla React frontend (http://localhost:5173)
./gradlew runAll

# Library-powered RxJS + TanStack Query React frontend (http://localhost:5174)
./gradlew runAllReactive

# Angular + RxJS + Signals frontend (http://localhost:4200)
./gradlew runAllAngular
```

* **Vanilla React Frontend UI (`frontend/`):** http://localhost:5173
* **Library-Powered React Frontend UI (`frontend-reactive/`):** http://localhost:5174
* **Angular Frontend UI (`frontend-angular/`):** http://localhost:4200
* **Backend API:** http://localhost:8080/books

Logs from both servers stream into the same terminal prefixed with `[backend]` and `[frontend]`. Press `Ctrl+C` to stop both servers cleanly.

---

### 2. Launch Only the Backend

To start only the Spring Boot WebFlux server on port `8080`:

```bash
./gradlew bootRun
```

You can test it directly at http://localhost:8080/books or stream SSE events in your browser at `http://localhost:8080/books/stream?size=20&delayMs=75`.

---

### 3. Launch Only a Frontend (or All Three Side-by-Side)

If the backend is already running (for example from your IDE or `./gradlew bootRun`), you can start any (or all!) frontend dev servers via Gradle:

```bash
./gradlew frontendRun          # Vanilla React frontend on http://localhost:5173
./gradlew frontendReactiveRun  # RxJS + React Query frontend on http://localhost:5174
./gradlew frontendAngularRun   # Angular + RxJS + Signals frontend on http://localhost:4200
```

Or directly with `npm`:

```bash
npm --prefix frontend install && npm --prefix frontend run dev
npm --prefix frontend-reactive install && npm --prefix frontend-reactive run dev
npm --prefix frontend-angular install && npm --prefix frontend-angular run dev
```

Each dev server automatically proxies `/books` (including `/books/stream`, `/books/count`, and `/books/genres`) to `http://localhost:8080`, avoiding CORS issues during local development.

---

## Running Tests & Production Frontend Build

Run the reactive backend unit and R2DBC repository tests:

```bash
./gradlew test
```

Build the production frontend bundles:

```bash
npm --prefix frontend run build
npm --prefix frontend-reactive run build
npm --prefix frontend-angular run build
```
