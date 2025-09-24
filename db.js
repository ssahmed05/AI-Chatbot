const mysql = require('mysql2/promise');

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'myaccount_13_may_2025'
};

let connection;

const connectDB = async () => {
  try {
    connection = await mysql.createConnection(dbConfig);
    console.log('Connected to MySQL database');
    return connection;
  } catch (error) {
    console.error('Database connection failed:', error);
    throw error;
  }
};

const executeQuery = async (query) => {
  try {
    const [rows] = await connection.execute(query);
    return rows;
  } catch (error) {
    console.error('Error executing query:', error);
    throw error;
  }
};

const getTableSchema = async () => {
  try {
    const [tables] = await connection.execute(`
      SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_KEY
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = ?
      ORDER BY TABLE_NAME, ORDINAL_POSITION
    `, [process.env.DB_NAME || 'myaccount_13_may_2025']);

    return tables;
  } catch (error) {
    console.error('Error getting table schema:', error);
    throw error;
  }
};

const closeDB = async () => {
  if (connection) {
    await connection.end();
    console.log('Database connection closed');
  }
};

module.exports = {
  connectDB,
  executeQuery,
  getTableSchema,
  closeDB
};