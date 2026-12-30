import { Dashboard } from "@/components/dashboard";
import { getDb } from "@/lib/db";
import { listDocuments } from "@/lib/documents";
import { requirePageUser } from "@/lib/session";

export default async function HomePage() {
  const user = await requirePageUser();
  return <Dashboard user={user} documents={await listDocuments(await getDb(), user.id)} />;
}
