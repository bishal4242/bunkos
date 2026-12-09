/** pnpm menu:import — re-run the BUNA menu import (adds missing products only). */
import { PrismaClient } from "@prisma/client";
import { importBunaMenu } from "./menu-importer";

const prisma = new PrismaClient();
importBunaMenu(prisma)
  .then((r) => console.log(r))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
