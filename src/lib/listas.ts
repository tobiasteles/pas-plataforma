import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";

/** Próxima posição no fim da lista (0 se estiver vazia). */
export async function proximaPosicao(listId: number): Promise<number> {
  const [{ m }] = await db.select({ m: sql<number>`coalesce(max(${s.listItems.position}), -1)::int` }).from(s.listItems).where(eq(s.listItems.listId, listId));
  return m + 1;
}
