import { createPostgres, setupDatabase } from "../src/lib/db";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    if (process.env.VERCEL) throw new Error("DATABASE_URL must be set in the Vercel project settings");
    console.log("DATABASE_URL is not set: the embedded database is set up when the app starts.");
    return;
  }
  await setupDatabase(await createPostgres(url));
  console.log("Database schema and demo data are ready.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
