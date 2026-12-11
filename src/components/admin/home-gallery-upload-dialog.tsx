"use client";

import { ImagePlusIcon, Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { confirmHomeGalleryPhotoAction } from "@/lib/actions/home-gallery";
import { compressPhotoFile } from "@/lib/image-compress";
import { ALLOWED_PHOTO_CONTENT_TYPES, MAX_PHOTO_BYTES, PHOTO_UPLOAD_HINT } from "@/lib/validation/photo";

type UploadItem = {
  id: string;
  file: File;
  status: "uploading" | "done" | "error";
  error?: string;
};

// Mirrors photo-upload-dialog.tsx's uploadOne, minus tournamentId - see that
// file for why this is a client-side presign+PUT rather than a route handler
// that receives the file body directly. `eventName` is typed once per batch
// (the dialog's own input, below) and applied to every file in it, rather
// than per-photo - an admin uploading 10 shots from one tournament final
// types "Фінал турніру з тенісу" once, not ten times.
async function uploadOne(file: File, eventName: string, eventNameEn: string): Promise<{ error?: string }> {
  const presignRes = await fetch("/api/home-gallery/presign", {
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
  if (!putRes.ok) {
    return { error: "Не вдалося завантажити файл у сховище" };
  }

  // The English caption (for /en) only when typed - most batches don't have one.
  return eventNameEn
    ? confirmHomeGalleryPhotoAction(key, eventName, undefined, eventNameEn)
    : confirmHomeGalleryPhotoAction(key, eventName);
}

export function HomeGalleryUploadDialog() {
  const [open, setOpen] = useState(false);
  const [eventName, setEventName] = useState("");
  const [eventNameEn, setEventNameEn] = useState("");
  const [items, setItems] = useState<UploadItem[]>([]);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const notifiedRef = useRef(false);
  const router = useRouter();

  const hasErrors = items.some((item) => item.status === "error");
  const allDone = items.length > 0 && items.every((item) => item.status !== "uploading");

  useEffect(() => {
    if (allDone && !hasErrors && !notifiedRef.current) {
      notifiedRef.current = true;
      toast.success(items.length === 1 ? "Фото завантажено" : `Завантажено фото: ${items.length}`);
    }
  }, [allDone, hasErrors, items.length]);

  function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const allowedTypes: readonly string[] = ALLOWED_PHOTO_CONTENT_TYPES;
    const toQueue: UploadItem[] = Array.from(fileList).map((file) => {
      if (!allowedTypes.includes(file.type)) {
        return { id: crypto.randomUUID(), file, status: "error", error: "Непідтримуваний формат файлу" };
      }
      if (file.size > MAX_PHOTO_BYTES) {
        return { id: crypto.randomUUID(), file, status: "error", error: "Файл завеликий (>20 МБ)" };
      }
      return { id: crypto.randomUUID(), file, status: "uploading" };
    });

    setItems((prev) => [...prev, ...toQueue]);
    if (inputRef.current) inputRef.current.value = "";

    const toUpload = toQueue.filter((item) => item.status === "uploading");
    if (toUpload.length === 0) return;

    const currentEventName = eventName.trim();
    const currentEventNameEn = eventNameEn.trim();
    startTransition(async () => {
      await Promise.all(
        toUpload.map(async (item) => {
          const compressed = await compressPhotoFile(item.file);
          const result = await uploadOne(compressed, currentEventName, currentEventNameEn);
          setItems((prev) =>
            prev.map((existing) =>
              existing.id === item.id
                ? result.error
                  ? { ...existing, status: "error", error: result.error }
                  : { ...existing, status: "done" }
                : existing,
            ),
          );
        }),
      );
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setItems([]);
          setEventName("");
          setEventNameEn("");
          notifiedRef.current = false;
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" />}>
        <ImagePlusIcon /> Додати фото
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Додати фото до &quot;Життя клубу&quot;</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="home-gallery-event-name">Назва події</Label>
          <Input
            id="home-gallery-event-name"
            placeholder="Наприклад: Фінал турніру з тенісу"
            value={eventName}
            onChange={(e) => setEventName(e.target.value)}
            disabled={isPending}
            maxLength={200}
          />
          <p className="text-xs text-muted-foreground">
            Підпис під фото на головній — один на все фото цього завантаження.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="home-gallery-event-name-en">Назва події англійською (необов&apos;язково, для /en)</Label>
          <Input
            id="home-gallery-event-name-en"
            lang="en"
            placeholder="For example: Tennis tournament final"
            value={eventNameEn}
            onChange={(e) => setEventNameEn(e.target.value)}
            disabled={isPending}
            maxLength={200}
          />
        </div>

        <input
          ref={inputRef}
          type="file"
          aria-label="Файли фото"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={isPending}
          onChange={(e) => handleFiles(e.target.files)}
          className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-2.5 file:py-1.5 file:text-sm file:font-medium"
        />
        <p className="text-xs text-muted-foreground">{PHOTO_UPLOAD_HINT}</p>

        {items.length > 0 && (
          <ul className="flex flex-col gap-1.5 text-sm">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">{item.file.name}</span>
                {item.status === "uploading" && (
                  <Loader2Icon className="size-4 shrink-0 animate-spin text-muted-foreground" />
                )}
                {item.status === "done" && <span className="shrink-0 text-xs text-muted-foreground">Готово</span>}
                {item.status === "error" && (
                  <span className="shrink-0 text-xs text-destructive">{item.error}</span>
                )}
              </li>
            ))}
          </ul>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={isPending}>
            Закрити
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
