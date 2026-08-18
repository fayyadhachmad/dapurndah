require("dotenv").config({
  path: ".env.local",
});

const { Client } = require("pg");

async function testNeon() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL: MISSING");
    process.exit(1);
  }

  console.log("DATABASE_URL: FOUND");

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
  });

  try {
    await client.connect();
    console.log("NEON CONNECTION: OK");

    const result = await client.query(`
      SELECT
        current_database() AS database,
        current_user AS user,
        NOW() AS server_time
    `);

    console.log("DATABASE:", result.rows[0].database);
    console.log("USER:", result.rows[0].user);
    console.log("SERVER TIME:", result.rows[0].server_time);
  } catch (error) {
    console.error("NEON CONNECTION: FAILED");
    console.error("ERROR NAME:", error?.name || "Unknown");
    console.error("ERROR MESSAGE:", error?.message || "No message");
    console.error("ERROR CODE:", error?.code || "No code");
  } finally {
    await client.end().catch(() => {});
  }
}

testNeon();