# SQLite database

The machine-readable SQLite schema and initial demo data are in [kanban-schema.json](./kanban-schema.json).

## Relationships and ordering

- A user has at most one board (`boards.user_id` is unique); the schema supports multiple users.
- A board has five fixed column IDs matching the current frontend. Their titles can change, while their IDs and positions remain stable.
- Cards reference a column within the same board. Each card has an integer position within that column.
- Composite keys allow each user's board to use the same fixed column and card IDs without collisions.
- Unique constraints prevent duplicate board-column positions and duplicate card positions within a column. Reordering or moving cards must update affected positions in a transaction.
- Foreign keys cascade when a user, board, or column is deleted. SQLite foreign-key enforcement must be enabled for every connection.

## MVP seed and credentials

Initialize the `user` account, its board, five fixed columns, and the eight demo cards from the JSON seed data. This matches the frontend's current [initialData](../frontend/src/lib/kanban.ts).

The hardcoded MVP password is not stored in SQLite. Backend board routes validate the MVP HTTP Basic credentials; the `users` table stores identities and supports future user accounts, not authentication secrets. The frontend sends those credentials with board API requests. HTTP Basic is only appropriate for this localhost-only MVP; it is not suitable for production or untrusted networks.

## File and initialization

Use `data/kanban.sqlite3` relative to the project root. In Docker, mount that directory from the host so the database survives container recreation. Create the directory and database file when missing.

On startup, enable foreign keys, create tables in a transaction, and seed the MVP user, board, columns, and cards only when the board is first created. Do not reseed or overwrite an existing board. Record schema version `1` using SQLite's `PRAGMA user_version`; later schema changes should use explicit versioned migrations.

## Status

The schema was approved before Part 6. The backend initializes the database from the JSON schema and seeds the demo board only when no board exists for the MVP user. The frontend reads the persisted board and sends mutations through the authenticated API.
