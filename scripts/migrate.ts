import { openDb } from "../src/server/db.ts";
const file = process.env.DATABASE_PATH || "./data/app.db";
openDb(file);
console.log(`Database ready at ${file}`);
