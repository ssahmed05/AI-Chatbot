require("dotenv").config();
const express = require("express");
const http = require("http");
const socketIO = require("socket.io");
const OpenAI = require("openai");
const { connectDB, executeQuery, getTableSchema, closeDB } = require("./db");

const app = express();
const server = http.createServer(app);
const io = socketIO(server);
const port = process.env.PORT || 3000;

// OpenAI API configuration
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

app.use(express.static("public"));

// Initialize database connection
let dbSchema = [];
connectDB()
  .then(async () => {
    dbSchema = await getTableSchema();
    console.log("Database schema loaded");
  })
  .catch(console.error);

io.on("connection", (socket) => {
  console.log("New user connected");

  // openai.models.list().then((res) => console.log(res.data));

  // Initialize the conversation history
  const conversationHistory = [];

  socket.on("sendMessage", async (message, callback) => {
    try {
      // Add the user message to the conversation history
      conversationHistory.push({ role: "user", content: message });

      // Create schema context for OpenAI
      const schemaContext =
        dbSchema.length > 0
          ? `
        Database Schema:
        ${dbSchema
          .map(
            (col) => `${col.TABLE_NAME}.${col.COLUMN_NAME} (${col.DATA_TYPE})`
          )
          .join("\n")}

        Available tables: ${[
          ...new Set(dbSchema.map((col) => col.TABLE_NAME)),
        ].join(", ")}
      `
          : "";

      // Enhanced system prompt for database queries
      const systemPrompt = {
        role: "system",
        content: `You are an AI assistant that can answer general questions and also retrieve information from a MySQL database.

${schemaContext}

CRITICAL: When the user asks about data that requires database access, you MUST respond with ONLY a SQL query wrapped in code blocks. Do NOT provide explanations or text before the SQL query.

For database questions, respond in this EXACT format:
\`\`\`sql
SELECT your_query_here FROM table_name WHERE conditions;
\`\`\`

Examples:
- User: "how many orders this month?" → You respond: \`\`\`sql\nSELECT COUNT(*) FROM orders WHERE MONTH(created_date) = MONTH(NOW()) AND YEAR(created_date) = YEAR(NOW());\n\`\`\`
- User: "show me customers" → You respond: \`\`\`sql\nSELECT * FROM customers LIMIT 10;\n\`\`\`

For non-database questions, respond normally as a helpful assistant.`,
      };

      // Prepare messages with system context
      const messages = [systemPrompt, ...conversationHistory];

      const completion = await openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: messages,
      });

      let response = completion.choices[0].message.content;

      console.log("AI Response:", response);

      // Check if the response contains a SQL query
      const sqlMatch = response.match(/```sql\s*([\s\S]*?)\s*```/);
      console.log("SQL Match found:", !!sqlMatch);
      if (sqlMatch) {
        const sqlQuery = sqlMatch[1].trim();
        console.log("Executing SQL:", sqlQuery);

        try {
          const queryResults = await executeQuery(sqlQuery);

          // Replace the response with just the formatted results
          if (queryResults.length > 0) {
            if (queryResults.length === 1 && Object.keys(queryResults[0]).length === 1) {
              // Single value result (like COUNT) - let AI generate appropriate response
              const value = Object.values(queryResults[0])[0];

              // Generate a second AI call to create a proper response with the data
              const responsePrompt = {
                role: "system",
                content: `User asked: "${message}"\nQuery result: ${value}\nRespond with a natural, direct answer using this number. Keep it brief and conversational.`
              };

              const responseCompletion = await openai.chat.completions.create({
                model: "gpt-3.5-turbo",
                messages: [responsePrompt]
              });

              response = responseCompletion.choices[0].message.content;
            } else {
              // Multiple results - let AI generate appropriate response
              const responsePrompt = {
                role: "system",
                content: `User asked: "${message}"\nQuery returned ${queryResults.length} records.\nFirst few records: ${JSON.stringify(queryResults.slice(0, 2), null, 2)}\n\nRespond with a natural, helpful answer. For yes/no questions, answer directly. For "show me" or "list" questions, provide a clean summary. Keep it conversational and concise.`
              };

              const responseCompletion = await openai.chat.completions.create({
                model: "gpt-3.5-turbo",
                messages: [responsePrompt]
              });

              response = responseCompletion.choices[0].message.content;
            }
          } else {
            response = "No results found.";
          }
        } catch (dbError) {
          response = `Database Error: ${dbError.message}`;
        }
      }

      // Add the assistant's response to the conversation history
      conversationHistory.push({ role: "assistant", content: response });

      socket.emit("message", response);
      callback();
    } catch (error) {
      console.error(error);
      callback("Error: Unable to connect to the chatbot");
    }
  });

  socket.on("disconnect", () => {
    console.log("User disconnected");
  });
});

server.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
