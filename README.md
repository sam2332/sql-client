# SQL Server MCP Server

A Model Context Protocol (MCP) server that provides AI assistants with the ability to connect to and query SQL Server databases.

## Features

- **Database Connection**: Connect to SQL Server instances with various authentication methods
- **Schema Exploration**: List tables, schemas, and get detailed table structures
- **Data Querying**: Execute SELECT queries and get formatted results
- **Data Modification**: Execute INSERT, UPDATE, DELETE operations
- **Table Data Retrieval**: Get table data with filtering and pagination
- **Database Information**: Get comprehensive database and server information

## Installation

1. Clone or download this project
2. Install dependencies:
   ```bash
   npm install
   ```
3. Build the project:
   ```bash
   npm run build
   ```

## Configuration

The MCP server can connect to SQL Server using either:
- **Windows Authentication** (recommended for local development)
- **SQL Server Authentication** (username/password)

## Available Tools

### `connect_database`
Connect to a SQL Server database.

**Parameters:**
- `server` (required): SQL Server instance name or IP address
- `database` (required): Database name
- `user` (optional): Username for SQL authentication
- `password` (optional): Password for SQL authentication
- `port` (optional): Port number (default: 1433)
- `encrypt` (optional): Enable encryption (default: true)
- `trustServerCertificate` (optional): Trust server certificate (default: false)

**Example:**
```json
{
  "server": "localhost\\SQLEXPRESS",
  "database": "AdventureWorks",
  "user": "sa",
  "password": "YourPassword"
}
```

### `list_tables`
List all tables in the connected database.

**Parameters:**
- `schema` (optional): Filter by schema name

### `describe_table`
Get the structure/schema of a specific table.

**Parameters:**
- `tableName` (required): Name of the table
- `schema` (optional): Schema name (default: "dbo")

### `execute_query`
Execute any SQL query (SELECT, INSERT, UPDATE, DELETE, etc.).

**Parameters:**
- `query` (required): SQL query to execute
- `parameters` (optional): Query parameters for parameterized queries

**Example:**
```json
{
  "query": "SELECT * FROM Users WHERE Age > @minAge",
  "parameters": {
    "minAge": 18
  }
}
```

### `get_table_data`
Get data from a specific table with optional filtering.

**Parameters:**
- `tableName` (required): Name of the table
- `schema` (optional): Schema name (default: "dbo")
- `limit` (optional): Maximum number of rows (default: 100)
- `where` (optional): WHERE clause conditions
- `orderBy` (optional): ORDER BY clause

### `list_schemas`
List all schemas in the database.

### `get_database_info`
Get general information about the connected database and server.

## Usage with MCP Clients

### With Claude Desktop

Add this server to your Claude Desktop configuration:

```json
{
  "mcpServers": {
    "sql-server": {
      "command": "node",
      "args": ["path/to/sql-server-mcp/dist/index.js"]
    }
  }
}
```

## Development

- **Build**: `npm run build`
- **Development**: `npm run dev`
- **Watch mode**: `npm run watch`

## Security Considerations

- Use Windows Authentication when possible for better security
- Store connection credentials securely
- Use parameterized queries to prevent SQL injection
- Limit database permissions for the connecting user
- Enable encryption for production connections

## Example Queries

Once connected, you can ask the AI to:

- "Show me all tables in the database"
- "Describe the structure of the Users table"
- "Get the first 10 rows from the Products table"
- "Find all customers from New York"
- "Update the price of product with ID 123"
- "Show me the database schema information"

## Troubleshooting

### Connection Issues
- Ensure SQL Server is running and accessible
- Check firewall settings
- Verify the server name and port
- For named instances, use the format: `servername\\instancename`

### Authentication Issues
- For Windows Authentication, ensure the user has database access
- For SQL Authentication, verify username and password
- Check if the login has proper permissions

## License

MIT License
