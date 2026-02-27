import { prisma } from "../lib/prisma";
import { DEFAULT_UNIVERSE } from "../lib/constants";

async function main() {
  await prisma.stockUniverse.createMany({
    data: DEFAULT_UNIVERSE.map((ticker) => ({
      ticker,
      isDefault: true,
    })),
    skipDuplicates: true,
  });

  console.log(`Seeded ${DEFAULT_UNIVERSE.length} default tickers.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
