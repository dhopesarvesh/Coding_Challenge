# Store Ratings

A role-based store ratings app built with React, Express, and PostgreSQL.

## Requirements

- Node.js 20+
- Docker Desktop (or a local PostgreSQL 14+ server)

## Start locally

1. Copy `server/.env.example` to `server/.env`. In PowerShell, run `Copy-Item server\.env.example server\.env`. The sample values work with the included local Docker database, which uses host port 5433 to avoid conflicts with a locally installed PostgreSQL server.
2. Start PostgreSQL: `docker compose up -d postgres`
3. Install dependencies: `npm.cmd install`
4. Create the tables: `npm.cmd run db:migrate`
5. Create the first administrator: `npm.cmd run db:seed-admin`
6. Start the API and frontend: `npm.cmd run dev`
7. Open the Vite URL printed in the terminal (normally http://localhost:5173).

The seed command prompts for the initial admin's name, email, and password. Normal users can register from the sign-in page. Admins can add users and stores, assign an owner when creating a store, or change the owner of an existing store from its details dialog.

Normal users can add an optional comment and multiple image, video, or PDF attachments to a rating. Attachments are limited to 20 MB total per rating. The assigned Store Owner and the reviewer can exchange messages on that rating; only those two parties can access the conversation. Re-run `npm.cmd run db:migrate` after updating the project to add rating comments, attachments, and conversations.

The user dashboard supports store search, rated/unrated filters, and sorting by name, average rating, or rating count. Store owners can search stores, reviewers, comments, and messages, then filter and sort reviews. Admins can open a dedicated profile page by selecting a person in the People table.

## App structure

- `client/`: React single-page application
- `server/`: Express API, validation, PostgreSQL access, and SQL schema

The API is available at `http://localhost:4000/api`. In development, Vite proxies `/api` requests to it. Authentication uses an HTTP-only cookie; set a unique `JWT_SECRET` and `CLIENT_ORIGIN` before deploying. Do not expose the database port or use the sample credentials outside local development.

## Roles

- **System Administrator**: dashboard totals; searchable/sortable user and store tables; create users and stores; inspect user/store details.
- **Normal User**: register, search stores, submit or update a 1–5 rating, and change password.
- **Store Owner**: see their assigned stores, average rating, and rating submissions; change password.

Names must be 20–60 characters, addresses up to 400 characters, email addresses must be valid, and passwords must be 8–16 characters with an uppercase letter and a special character.

If a database command reports that `DATABASE_URL` is missing, confirm `server/.env` exists and contains the connection string for your PostgreSQL instance. The server loads this file relative to its own directory, regardless of the terminal's current directory.
