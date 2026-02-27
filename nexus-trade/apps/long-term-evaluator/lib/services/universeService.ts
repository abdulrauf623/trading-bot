import { prisma } from "@/lib/prisma";
import { DEFAULT_UNIVERSE } from "@/lib/constants";

export async function ensureDefaultUniverse(): Promise<void> {
  const count = await prisma.stockUniverse.count({ where: { isDefault: true } });
  if (count > 0) return;

  await prisma.stockUniverse.createMany({
    data: DEFAULT_UNIVERSE.map((ticker) => ({
      ticker,
      isDefault: true,
    })),
    skipDuplicates: true,
  });
}

export async function getUniverse(kind: string | null): Promise<string[]> {
  await ensureDefaultUniverse();

  if (kind === "watchlist") {
    const rows = await prisma.stockUniverse.findMany({
      where: { isDefault: true },
      orderBy: { ticker: "asc" },
      take: 100,
    });
    return rows.map((row) => row.ticker);
  }

  const rows = await prisma.stockUniverse.findMany({
    orderBy: { ticker: "asc" },
    take: 100,
  });
  return rows.map((row) => row.ticker);
}
