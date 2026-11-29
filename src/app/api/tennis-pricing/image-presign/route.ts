import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { withApiErrorHandling } from "@/lib/api-auth";
import { readJsonBody } from "@/lib/api-body";
import { requireDomainAdmin } from "@/lib/permissions";
import { createPresignedUploadUrl, sanitizeFileName } from "@/lib/r2";
import { tennisPricingImagePresignRequestSchema } from "@/lib/validation/photo";

// Presigns the browser's direct PUT of a new price-list image to R2 (same flow
// as a menu item's photo, docs/PHOTOS.md). The key's "tennis-pricing/" prefix is
// what updateTennisPricingImageAction checks before saving it.
// No session -> 401, signed in without Tennis admin rights -> 403, via withApiErrorHandling.
export const POST = withApiErrorHandling(async (request: Request) => {
  await requireDomainAdmin("TENNIS", request);

  const body = await readJsonBody(request);
  const parsed = tennisPricingImagePresignRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Некоректні дані запиту" }, { status: 400 });
  }

  const { fileName, contentType, contentLength } = parsed.data;
  const key = `tennis-pricing/${randomUUID()}-${sanitizeFileName(fileName)}`;
  const uploadUrl = await createPresignedUploadUrl(key, contentType, contentLength);

  return NextResponse.json({ uploadUrl, key });
});
