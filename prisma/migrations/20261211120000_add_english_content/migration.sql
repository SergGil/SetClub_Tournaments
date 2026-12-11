-- English version of admin-entered content (docs/I18N.md). All nullable:
-- an empty English field falls back to the Ukrainian text, so existing rows
-- and the old code keep working unchanged.

-- AlterTable
ALTER TABLE "news_posts" ADD COLUMN "titleEn" TEXT,
ADD COLUMN "bodyEn" TEXT;

-- AlterTable
ALTER TABLE "menu_sections" ADD COLUMN "nameEn" TEXT,
ADD COLUMN "taglineEn" TEXT;

-- AlterTable
ALTER TABLE "menu_items" ADD COLUMN "nameEn" TEXT,
ADD COLUMN "descriptionEn" TEXT;

-- AlterTable
ALTER TABLE "coffee_page_settings" ADD COLUMN "heroTitleEn" TEXT,
ADD COLUMN "heroSubtitleEn" TEXT;

-- AlterTable
ALTER TABLE "home_panel_settings" ADD COLUMN "eyebrowEn" TEXT,
ADD COLUMN "titleEn" TEXT,
ADD COLUMN "descriptionEn" TEXT;

-- AlterTable
ALTER TABLE "tennis_prices" ADD COLUMN "labelEn" TEXT,
ADD COLUMN "unitEn" TEXT,
ADD COLUMN "descriptionEn" TEXT;

-- AlterTable
ALTER TABLE "tennis_pricing_settings" ADD COLUMN "introEn" TEXT;

-- AlterTable
ALTER TABLE "home_gallery_photos" ADD COLUMN "captionEn" TEXT;

-- AlterTable
ALTER TABLE "tournaments" ADD COLUMN "nameEn" TEXT,
ADD COLUMN "descriptionEn" TEXT;

-- AlterTable
ALTER TABLE "padel_tournaments" ADD COLUMN "nameEn" TEXT,
ADD COLUMN "descriptionEn" TEXT;
