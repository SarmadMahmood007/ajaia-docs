/** The first database request creates the local database, which is slow, so do it before any test is timed. */
export default async function globalSetup() {
  await fetch("http://localhost:3200/p/warm-up");
}
