"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";
import type { CaseImage, CaseStep } from "@/lib/types";

interface CaseGalleryProps {
  images: CaseImage[];
  steps?: CaseStep[];
}

export function CaseGallery({ images, steps = [] }: CaseGalleryProps) {
  const { t } = useI18n();
  const [activeId, setActiveId] = useState<number | null>(images[0]?.id ?? null);
  const [fullscreen, setFullscreen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Derive the visible image; if the list changes (upload/delete/reorder) fall back to the first one.
  const active = useMemo(() => images.find((img) => img.id === activeId) ?? images[0] ?? null, [images, activeId]);
  const activeIndex = active ? Math.max(0, images.findIndex((img) => img.id === active.id)) : 0;

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullscreen(false);
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
    };
    window.addEventListener("keydown", onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreen, activeIndex, images.length]);

  if (images.length === 0) {
    return <p className="text-[13px] text-charcoal/65">{t.cases.detail.galleryEmpty}</p>;
  }

  function move(delta: number) {
    if (images.length === 0) return;
    const next = (activeIndex + delta + images.length) % images.length;
    setActiveId(images[next].id);
  }

  function stepTitle(stepId: number | null): string | null {
    if (!stepId) return null;
    const found = steps.find((step) => step.id === stepId);
    return found ? found.title : null;
  }

  const grouped = images.some((img) => img.stage && img.stage.trim() !== "");
  const stages: Array<{ key: string; label: string; items: CaseImage[] }> = [];
  if (grouped) {
    for (const img of images) {
      const stage = img.stage?.trim() || t.cases.gallery.ungrouped;
      let bucket = stages.find((s) => s.key === stage);
      if (!bucket) {
        bucket = { key: stage, label: stage, items: [] };
        stages.push(bucket);
      }
      bucket.items.push(img);
    }
  }

  const selectImage = (id: number) => setActiveId(id);

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-2xl border border-hairline bg-soft">
        <button
          type="button"
          onClick={() => setFullscreen(true)}
          className="group relative block w-full cursor-zoom-in bg-ink/5"
          aria-label={t.cases.gallery.fullscreen}
        >
          <img
            key={active?.id}
            src={active?.fileUrl}
            alt={active?.caption || active?.description || `${t.cases.gallery.image} ${activeIndex + 1}`}
            className="mx-auto max-h-[26rem] w-full object-contain sm:max-h-[32rem]"
            loading="lazy"
            decoding="async"
          />
        </button>
        <div className="flex items-center justify-between gap-3 border-t border-hairline bg-paper px-4 py-3">
          <button
            type="button"
            onClick={() => move(-1)}
            disabled={images.length < 2}
            className="rounded-full border border-hairline px-3 py-1.5 text-[12px] font-medium text-ink hover:border-charcoal/40 disabled:opacity-40"
            aria-label={t.cases.gallery.previous}
          >
            ‹ {t.cases.gallery.previous}
          </button>
          <span className="text-[12px] text-muted ltr-numeric">
            {t.cases.gallery.image} {activeIndex + 1} {t.cases.gallery.of} {images.length}
          </span>
          <button
            type="button"
            onClick={() => move(1)}
            disabled={images.length < 2}
            className="rounded-full border border-hairline px-3 py-1.5 text-[12px] font-medium text-ink hover:border-charcoal/40 disabled:opacity-40"
            aria-label={t.cases.gallery.next}
          >
            {t.cases.gallery.next} ›
          </button>
        </div>
      </div>

      {active && (active.caption || active.description || stepTitle(active.stepId) || active.stage) && (
        <div className="rounded-xl border border-hairline bg-paper px-4 py-3">
          {active.caption && <p className="text-[13.5px] font-medium text-ink" dir="auto">{active.caption}</p>}
          {active.description && <p className="mt-1 text-[13px] leading-6 text-charcoal/75" dir="auto">{active.description}</p>}
          <p className="mt-1.5 flex flex-wrap gap-x-3 text-[11px] text-muted">
            <span>{t.cases.mediaTypes[active.mediaType as keyof typeof t.cases.mediaTypes] ?? active.mediaType}</span>
            {stepTitle(active.stepId) && <span>{t.cases.detail.step}: {stepTitle(active.stepId)}</span>}
            {active.stage && <span>{active.stage}</span>}
          </p>
        </div>
      )}

      {grouped ? (
        <div className="flex flex-col gap-3">
          {stages.map((stage) => (
            <div key={stage.key}>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{stage.label}</p>
              <div className="flex flex-wrap gap-2" role="list" aria-label={t.cases.gallery.thumbnails}>
                {stage.items.map((img) => (
                  <Thumb key={img.id} image={img} active={img.id === activeId} label={t.cases.gallery.image} onSelect={selectImage} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2" role="list" aria-label={t.cases.gallery.thumbnails}>
          {images.map((img) => (
            <Thumb key={img.id} image={img} active={img.id === activeId} label={t.cases.gallery.image} onSelect={selectImage} />
          ))}
        </div>
      )}

      {fullscreen && active && (
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={t.cases.gallery.fullscreen}
          className="fixed inset-0 z-[80] flex flex-col bg-ink/95 outline-none"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 text-paper sm:px-6">
            <span className="text-[12px] ltr-numeric">
              {t.cases.gallery.image} {activeIndex + 1} {t.cases.gallery.of} {images.length}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => move(-1)} className="rounded-full border border-paper/30 px-3 py-1.5 text-[12px]" aria-label={t.cases.gallery.previous}>‹</button>
              <button type="button" onClick={() => move(1)} className="rounded-full border border-paper/30 px-3 py-1.5 text-[12px]" aria-label={t.cases.gallery.next}>›</button>
              <button type="button" onClick={() => setFullscreen(false)} className="rounded-full bg-paper px-3 py-1.5 text-[12px] font-medium text-ink" aria-label={t.cases.gallery.close}>
                {t.cases.gallery.close}
              </button>
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-hidden px-4" onClick={() => setFullscreen(false)}>
            <img
              src={active.fileUrl}
              alt={active.caption || active.description || `${t.cases.gallery.image} ${activeIndex + 1}`}
              className="max-h-[80vh] max-w-full object-contain"
              onClick={(event) => event.stopPropagation()}
            />
          </div>
          <div className="px-4 py-4 text-center text-[13px] text-paper/90 sm:px-6">
            {active.caption && <p className="font-medium" dir="auto">{active.caption}</p>}
            {active.description && <p className="mt-1 text-paper/70" dir="auto">{active.description}</p>}
            <p className="mt-2 text-[11px] text-paper/50">{t.cases.gallery.viewerHint}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function Thumb({ image, active, label, onSelect }: { image: CaseImage; active: boolean; label: string; onSelect: (id: number) => void }) {
  return (
    <button
      type="button"
      role="listitem"
      onClick={() => onSelect(image.id)}
      aria-current={active ? "true" : undefined}
      aria-label={image.caption || `${label} ${image.id}`}
      className={cn(
        "relative h-16 w-20 overflow-hidden rounded-lg border-2 bg-mist transition-colors focus-visible:outline-2 focus-visible:outline-offset-2",
        active ? "border-ink" : "border-transparent hover:border-charcoal/30",
      )}
    >
      <img src={image.thumbnailUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
    </button>
  );
}
