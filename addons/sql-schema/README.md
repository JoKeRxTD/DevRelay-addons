# SQL schema browser

Reads `CREATE TABLE` and `ALTER TABLE … ADD` in your project's `.sql` files and uses them in your Lua queries.

- **SQL schema tab** (right sidebar): every table with its columns, types and keys, where it is defined and which queries use it. Insert a table name or a ready `SELECT … WHERE key = ?`.
- **Completion** inside `MySQL.*` and `exports.oxmysql:*` query strings: table names after `FROM`, `JOIN`, `INTO` and `UPDATE`, and the columns of the tables the query names.
- **Hover** a table or column name in a query to see its columns or type.
- **Problems:** a warning for misspelt table names and for unknown columns in queries that use one table (`INSERT` column lists, `SET`, `WHERE`, `ORDER BY`), with a "Did you mean". Tables not in any `.sql` file only get an info note, since they may come from a resource outside the project. Can be turned off in Settings.

Permissions: read project files.
