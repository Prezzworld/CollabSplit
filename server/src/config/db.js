require("dotenv").config();
const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");

const pool = new Pool({
  connectionString: process.env.POSTGRE_URL,
  ssl: {
    // TODO: Verify DB certificate before going live
    // rejectUnauthorized: true, 
    ca: fs.readFileSync(path.join(__dirname, "../../certs/CollabSplit-DB-ca.crt"), "utf8")
  },
});

pool
  .query("SELECT 1")
  .then(() =>
    console.log("Connected to RumptyCloud postgreSQL database successfully"),
  )
  .catch((err) =>
    console.error("Database connection error: ", err.stack || err),
  );

pool.on("error", (err, client) =>
  console.error("Error has occured: ", err, client),
);

module.exports = pool;
