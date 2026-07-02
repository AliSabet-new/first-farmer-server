import { and, eq, ne } from "drizzle-orm";

import { articles } from "@/config";
import { slugify } from "@/common/utils/slug";
import type { DbOrTx } from "@/common/types/db.types";

export async function resolveUniqueArticleSlug(
  tx: DbOrTx,
  title: string,
  explicitSlug?: string,
  excludeId?: number,
): Promise<string> {
  const base = explicitSlug?.trim() || slugify(title, "art");

  let candidate = base;
  let suffix = 0;

  while (true) {
    const [row] = await tx
      .select({ id: articles.id })
      .from(articles)
      .where(
        and(
          eq(articles.slug, candidate),
          excludeId != null ? ne(articles.id, excludeId) : undefined,
        ),
      )
      .limit(1);

    if (!row) return candidate;
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
}
