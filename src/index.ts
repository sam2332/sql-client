#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
  CallToolResult,
  TextContent,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import sql from 'mssql';
import { z } from 'zod';

// Configuration schema
const ConfigSchema = z.object({
  server: z.string(),
  database: z.string(),
  user: z.string().optional(),
  password: z.string().optional(),
  port: z.number().default(1433),
  encrypt: z.boolean().default(true),
  trustServerCertificate: z.boolean().default(false),
});

type Config = z.infer<typeof ConfigSchema>;

class SqlServerMCP {
  private server: Server;
  private pool: sql.ConnectionPool | null = null;
  private config: Config | null = null;

  constructor() {
    this.server = new Server(
      {
        name: 'sql-server-mcp',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
          resources: {},
        },
      }
    );

    this.setupToolHandlers();
    this.setupResourceHandlers();
  }

  private setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'connect_database',
            description: 'Connect to a SQL Server database',
            inputSchema: {
              type: 'object',
              properties: {
                server: {
                  type: 'string',
                  description: 'SQL Server instance name or IP address',
                },
                database: {
                  type: 'string',
                  description: 'Database name',
                },
                user: {
                  type: 'string',
                  description: 'Username (optional if using Windows authentication)',
                },
                password: {
                  type: 'string',
                  description: 'Password (optional if using Windows authentication)',
                },
                port: {
                  type: 'number',
                  description: 'Port number (default: 1433)',
                  default: 1433,
                },
                encrypt: {
                  type: 'boolean',
                  description: 'Enable encryption (default: true)',
                  default: true,
                },
                trustServerCertificate: {
                  type: 'boolean',
                  description: 'Trust server certificate (default: false)',
                  default: false,
                },
              },
              required: ['server', 'database'],
            },
          },
          {
            name: 'list_tables',
            description: 'List all tables in the connected database',
            inputSchema: {
              type: 'object',
              properties: {
                schema: {
                  type: 'string',
                  description: 'Schema name to filter tables (optional)',
                },
              },
            },
          },
          {
            name: 'describe_table',
            description: 'Get the structure/schema of a specific table',
            inputSchema: {
              type: 'object',
              properties: {
                tableName: {
                  type: 'string',
                  description: 'Name of the table to describe',
                },
                schema: {
                  type: 'string',
                  description: 'Schema name (optional, defaults to dbo)',
                  default: 'dbo',
                },
              },
              required: ['tableName'],
            },
          },
          {
            name: 'execute_query',
            description: 'Execute a SQL query (SELECT, INSERT, UPDATE, DELETE, etc.)',
            inputSchema: {
              type: 'object',
              properties: {
                query: {
                  type: 'string',
                  description: 'SQL query to execute',
                },
                parameters: {
                  type: 'object',
                  description: 'Query parameters for parameterized queries',
                },
              },
              required: ['query'],
            },
          },
          {
            name: 'get_table_data',
            description: 'Get data from a specific table with optional filtering',
            inputSchema: {
              type: 'object',
              properties: {
                tableName: {
                  type: 'string',
                  description: 'Name of the table',
                },
                schema: {
                  type: 'string',
                  description: 'Schema name (optional, defaults to dbo)',
                  default: 'dbo',
                },
                limit: {
                  type: 'number',
                  description: 'Maximum number of rows to return (default: 100)',
                  default: 100,
                },
                where: {
                  type: 'string',
                  description: 'WHERE clause conditions (optional)',
                },
                orderBy: {
                  type: 'string',
                  description: 'ORDER BY clause (optional)',
                },
              },
              required: ['tableName'],
            },
          },
          {
            name: 'list_schemas',
            description: 'List all schemas in the database',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'get_database_info',
            description: 'Get general information about the connected database',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
        ] as Tool[],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'connect_database':
            return await this.connectDatabase(args);
          case 'list_tables':
            return await this.listTables(args);
          case 'describe_table':
            return await this.describeTable(args);
          case 'execute_query':
            return await this.executeQuery(args);
          case 'get_table_data':
            return await this.getTableData(args);
          case 'list_schemas':
            return await this.listSchemas();
          case 'get_database_info':
            return await this.getDatabaseInfo();
          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
        return {
          content: [
            {
              type: 'text',
              text: `Error: ${errorMessage}`,
            } as TextContent,
          ],
        } as CallToolResult;
      }
    });
  }

  private setupResourceHandlers() {
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      return {
        resources: [],
      };
    });

    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      throw new Error(`Resource not found: ${request.params.uri}`);
    });
  }

  private async connectDatabase(args: any): Promise<CallToolResult> {
    try {
      this.config = ConfigSchema.parse(args);
      
      const poolConfig: sql.config = {
        server: this.config.server,
        database: this.config.database,
        port: this.config.port,
        options: {
          encrypt: this.config.encrypt,
          trustServerCertificate: this.config.trustServerCertificate,
        },
      };

      // Add authentication if provided
      if (this.config.user && this.config.password) {
        poolConfig.user = this.config.user;
        poolConfig.password = this.config.password;
      } 

      // Close existing connection if any
      if (this.pool) {
        await this.pool.close();
      }

      this.pool = new sql.ConnectionPool(poolConfig);
      await this.pool.connect();

      return {
        content: [
          {
            type: 'text',
            text: `Successfully connected to SQL Server database '${this.config.database}' on server '${this.config.server}'`,
          } as TextContent,
        ],
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      return {
        content: [
          {
            type: 'text',
            text: `Failed to connect to database: ${errorMessage}`,
          } as TextContent,
        ],
      };
    }
  }

  private async listTables(args: any): Promise<CallToolResult> {
    if (!this.pool) {
      throw new Error('No database connection. Please connect to a database first.');
    }

    const { schema } = args;
    let query = `
      SELECT 
        TABLE_SCHEMA,
        TABLE_NAME,
        TABLE_TYPE
      FROM INFORMATION_SCHEMA.TABLES
      WHERE TABLE_TYPE = 'BASE TABLE'
    `;

    if (schema) {
      query += ` AND TABLE_SCHEMA = '${schema}'`;
    }

    query += ' ORDER BY TABLE_SCHEMA, TABLE_NAME';

    const result = await this.pool.request().query(query);
    
    const tableList = result.recordset.map((row: any) => 
      `${row.TABLE_SCHEMA}.${row.TABLE_NAME}`
    ).join('\n');

    return {
      content: [
        {
          type: 'text',
          text: `Tables in database:\n${tableList}`,
        } as TextContent,
      ],
    };
  }

  private async describeTable(args: any): Promise<CallToolResult> {
    if (!this.pool) {
      throw new Error('No database connection. Please connect to a database first.');
    }

    const { tableName, schema = 'dbo' } = args;

    const query = `
      SELECT 
        COLUMN_NAME,
        DATA_TYPE,
        IS_NULLABLE,
        COLUMN_DEFAULT,
        CHARACTER_MAXIMUM_LENGTH,
        NUMERIC_PRECISION,
        NUMERIC_SCALE,
        ORDINAL_POSITION
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_NAME = '${tableName}' AND TABLE_SCHEMA = '${schema}'
      ORDER BY ORDINAL_POSITION
    `;

    const result = await this.pool.request().query(query);

    if (result.recordset.length === 0) {
      return {
        content: [
          {
            type: 'text',
            text: `Table '${schema}.${tableName}' not found.`,
          } as TextContent,
        ],
      };
    }

    const tableStructure = result.recordset.map((col: any) => {
      let dataType = col.DATA_TYPE;
      if (col.CHARACTER_MAXIMUM_LENGTH) {
        dataType += `(${col.CHARACTER_MAXIMUM_LENGTH})`;
      } else if (col.NUMERIC_PRECISION) {
        dataType += `(${col.NUMERIC_PRECISION}${col.NUMERIC_SCALE ? ',' + col.NUMERIC_SCALE : ''})`;
      }
      
      return `${col.COLUMN_NAME}: ${dataType} ${col.IS_NULLABLE === 'YES' ? 'NULL' : 'NOT NULL'}${col.COLUMN_DEFAULT ? ' DEFAULT ' + col.COLUMN_DEFAULT : ''}`;
    }).join('\n');

    return {
      content: [
        {
          type: 'text',
          text: `Table structure for ${schema}.${tableName}:\n${tableStructure}`,
        } as TextContent,
      ],
    };
  }

  private async executeQuery(args: any): Promise<CallToolResult> {
    if (!this.pool) {
      throw new Error('No database connection. Please connect to a database first.');
    }

    const { query, parameters } = args;
    const request = this.pool.request();

    // Add parameters if provided
    if (parameters) {
      Object.entries(parameters).forEach(([key, value]) => {
        request.input(key, value);
      });
    }

    const result = await request.query(query);

    let output = '';
    
    if (result.recordset && result.recordset.length > 0) {
      // Format the results as a table
      const headers = Object.keys(result.recordset[0]);
      output += headers.join('\t') + '\n';
      output += headers.map(() => '---').join('\t') + '\n';
      
      result.recordset.forEach((row: any) => {
        output += headers.map(header => row[header] ?? 'NULL').join('\t') + '\n';
      });
    } else if (result.rowsAffected && result.rowsAffected.length > 0) {
      output = `Query executed successfully. Rows affected: ${result.rowsAffected[0]}`;
    } else {
      output = 'Query executed successfully. No rows returned.';
    }

    return {
      content: [
        {
          type: 'text',
          text: output,
        } as TextContent,
      ],
    };
  }

  private async getTableData(args: any): Promise<CallToolResult> {
    if (!this.pool) {
      throw new Error('No database connection. Please connect to a database first.');
    }

    const { tableName, schema = 'dbo', limit = 100, where, orderBy } = args;

    let query = `SELECT TOP ${limit} * FROM [${schema}].[${tableName}]`;
    
    if (where) {
      query += ` WHERE ${where}`;
    }
    
    if (orderBy) {
      query += ` ORDER BY ${orderBy}`;
    }

    const result = await this.pool.request().query(query);

    if (result.recordset.length === 0) {
      return {
        content: [
          {
            type: 'text',
            text: `No data found in table ${schema}.${tableName}`,
          } as TextContent,
        ],
      };
    }

    const headers = Object.keys(result.recordset[0]);
    let output = headers.join('\t') + '\n';
    output += headers.map(() => '---').join('\t') + '\n';
    
    result.recordset.forEach((row: any) => {
      output += headers.map(header => row[header] ?? 'NULL').join('\t') + '\n';
    });

    return {
      content: [
        {
          type: 'text',
          text: `Data from ${schema}.${tableName} (showing ${result.recordset.length} rows):\n${output}`,
        } as TextContent,
      ],
    };
  }

  private async listSchemas(): Promise<CallToolResult> {
    if (!this.pool) {
      throw new Error('No database connection. Please connect to a database first.');
    }

    const query = `
      SELECT SCHEMA_NAME
      FROM INFORMATION_SCHEMA.SCHEMATA
      ORDER BY SCHEMA_NAME
    `;

    const result = await this.pool.request().query(query);
    
    const schemaList = result.recordset.map((row: any) => row.SCHEMA_NAME).join('\n');

    return {
      content: [
        {
          type: 'text',
          text: `Schemas in database:\n${schemaList}`,
        } as TextContent,
      ],
    };
  }

  private async getDatabaseInfo(): Promise<CallToolResult> {
    if (!this.pool || !this.config) {
      throw new Error('No database connection. Please connect to a database first.');
    }

    const queries = [
      "SELECT @@VERSION AS sql_server_version",
      "SELECT DB_NAME() AS current_database",
      "SELECT COUNT(*) AS table_count FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE'",
      "SELECT COUNT(*) AS view_count FROM INFORMATION_SCHEMA.VIEWS",
    ];

    const results = await Promise.all(
      queries.map(query => this.pool!.request().query(query))
    );

    const info = `
Database Information:
- Server: ${this.config.server}
- Database: ${this.config.database}
- SQL Server Version: ${results[0].recordset[0].sql_server_version}
- Current Database: ${results[1].recordset[0].current_database}
- Total Tables: ${results[2].recordset[0].table_count}
- Total Views: ${results[3].recordset[0].view_count}
    `.trim();

    return {
      content: [
        {
          type: 'text',
          text: info,
        } as TextContent,
      ],
    };
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
  }
}

const server = new SqlServerMCP();
server.run().catch(console.error);
