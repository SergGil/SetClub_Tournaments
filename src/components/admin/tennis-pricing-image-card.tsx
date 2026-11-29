"use client";

import { EyeOffIcon, ImageUpIcon, Loader2Icon, RotateCcwIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { updateTennisPricingImageAction } from "@/lib/actions/tennis-pricing";
import { compressPhotoFile } from "@/lib/image-compress";
import type { TennisPricingImage } from "@/lib/queries/tennis-pricing";
import { ALLOWED_PHOTO_CONTENT_TYPES, MAX_PHOTO_BYTES, PHOTO_UPLOAD_HINT } from "@/lib/validation/photo";
import type { TennisPricingImageInput } from "@/lib/validation/tennis-pricing";

/** Presign + direct PUT to R2, same browser -> R2 flow as MenuPhotoField (docs/PHOTOS.md). */
async function uploadImage(file: File): Promise<{ key?: string; error?: string }> {
  const presignRes = await fetch("/api/tennis-pricing/image-presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName: file.name, contentType: file.type, contentLength: file.size }),
  });
  if (!presignRes.ok) {
    const body = (await presignRes.json().catch(() => null)) as { error?: string } | null;
    return { error: body?.error ?? "Не вдалося підготувати завантаження" };
  }
  const { uploadUrl, key } = (await presignRes.json()) as { uploadUrl: string; key: string };

  const putRes = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
  if (!putRes.ok) return { error: "Не вдалося завантажити файл у сховище" };
  return { key };
}

const SUCCESS_MESSAGE: Record<TennisPricingImageInput["mode"], string> = {
  upload: "Нову картинку збережено",
  hide: "Картинку прибрано зі сторінки",
  restore: "Повернуто стандартну картинку",
};

const STATUS: Record<TennisPricingImage["kind"], string> = {
  default: "Зараз: стандартна картинка, з якою запускався сайт.",
  custom: "Зараз: завантажена вами картинка.",
  hidden: "Зараз: без картинки — ціни займають усю ширину.",
};

/**
 * The designed price-list card left of the prices on /tennis/pricing. Its
 * prices are printed on the image itself, so after a price change it's either
 * replaced with a fresh one or hidden (docs/TENNIS_PRICING.md). Each button
 * saves straight away - there's no form around it. Hiding or restoring while
 * an uploaded image is shown deletes that upload, so those ask first.
 */
export function TennisPricingImageCard({ image }: { image: TennisPricingImage }) {
  const [pending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"hide" | "restore" | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const busy = pending || uploading;

  function save(input: TennisPricingImageInput) {
    setError(null);
    startTransition(async () => {
      const result = await updateTennisPricingImageAction(input);
      if (result.error) setError(result.error);
      else toast.success(SUCCESS_MESSAGE[input.mode]);
    });
  }

  /** Hide/restore: straight away, unless it would throw away an uploaded image. */
  function requestChange(mode: "hide" | "restore") {
    if (image.kind === "custom") setConfirming(mode);
    else save({ mode });
  }

  async function handleFile(file: File) {
    setError(null);
    const allowedTypes: readonly string[] = ALLOWED_PHOTO_CONTENT_TYPES;
    if (!allowedTypes.includes(file.type)) {
      setError("Непідтримуваний формат файлу");
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError(`Файл завеликий (>${MAX_PHOTO_BYTES / (1024 * 1024)} МБ)`);
      return;
    }
    setUploading(true);
    const result = await uploadImage(await compressPhotoFile(file));
    setUploading(false);
    if (result.error || !result.key) {
      setError(result.error ?? "Не вдалося завантажити картинку");
      return;
    }
    save({ mode: "upload", key: result.key });
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border bg-card p-4">
      <div>
        <p className="font-medium">Картинка-прайс</p>
        <p className="text-sm text-muted-foreground">
          Стоїть ліворуч від цін. Ціни на ній надруковані, тому після зміни цін завантажте нову картинку або
          приберіть її зі сторінки.
        </p>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {image.kind === "hidden" ? (
          <div className="grid aspect-[3/4] w-36 shrink-0 place-items-center rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
            Картинку прибрано
          </div>
        ) : (
          // Plain <img>, like MenuPhotoField's preview: a small admin thumbnail,
          // either the bundled file or an R2 upload.
          // oxlint-disable-next-line nextjs/no-img-element
          <img
            src={image.url}
            alt="Поточна картинка-прайс"
            className="aspect-[3/4] w-36 shrink-0 rounded-md border object-cover"
          />
        )}

        <div className="flex flex-col gap-3">
          <p className="text-sm">{STATUS[image.kind]}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy}>
              {uploading ? <Loader2Icon className="animate-spin" /> : <ImageUpIcon />}
              {uploading ? "Завантаження…" : "Завантажити нову"}
            </Button>
            {image.kind !== "hidden" && (
              <Button type="button" variant="outline" onClick={() => requestChange("hide")} disabled={busy}>
                <EyeOffIcon /> Прибрати зі сторінки
              </Button>
            )}
            {image.kind !== "default" && (
              <Button type="button" variant="outline" onClick={() => requestChange("restore")} disabled={busy}>
                <RotateCcwIcon /> Повернути стандартну
              </Button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-label="Файл нової картинки-прайсу"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void handleFile(file);
            }}
          />
          <p className="text-xs text-muted-foreground">
            {PHOTO_UPLOAD_HINT}. На сторінці картинка стоїть у рамці 3:4, тож краї вищої картинки обрізаються —
            тримайте ціни ближче до центру.
          </p>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
      </div>

      <AlertDialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirming === "hide" ? "Прибрати картинку зі сторінки?" : "Повернути стандартну картинку?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Завантажену картинку буде видалено. Щоб повернути її, доведеться завантажити файл ще раз.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Скасувати</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirming) save({ mode: confirming });
                setConfirming(null);
              }}
            >
              {confirming === "hide" ? "Прибрати" : "Повернути"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
