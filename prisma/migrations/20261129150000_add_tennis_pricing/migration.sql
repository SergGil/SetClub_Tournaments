-- CreateEnum
CREATE TYPE "TennisPriceKey" AS ENUM ('COURT_RENTAL', 'EQUIPMENT_RENTAL', 'BALL_BASKET', 'BALL_MACHINE');

-- CreateTable
CREATE TABLE "tennis_prices" (
    "key" "TennisPriceKey" NOT NULL,
    "label" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tennis_prices_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "tennis_pricing_settings" (
    "id" TEXT NOT NULL,
    "intro" TEXT NOT NULL,
    "imageKey" TEXT,
    "imageHidden" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tennis_pricing_settings_pkey" PRIMARY KEY ("id")
);

