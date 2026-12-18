"use client";

import { Button } from "./Button";

interface PaginationProps {
  currentPage: number;
  lastPage: number;
  labels: { previous: string; next: string; page: string; of: string };
  onPage: (page: number) => void;
  disabled?: boolean;
}

export function Pagination({ currentPage, lastPage, labels, onPage, disabled }: PaginationProps) {
  if (lastPage <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      <Button type="button" size="sm" variant="secondary" disabled={currentPage <= 1 || disabled} onClick={() => onPage(Math.max(1, currentPage - 1))}>
        {labels.previous}
      </Button>
      <span className="text-[12.5px] text-muted ltr-numeric">
        {labels.page} {currentPage} {labels.of} {lastPage}
      </span>
      <Button type="button" size="sm" variant="secondary" disabled={currentPage >= lastPage || disabled} onClick={() => onPage(currentPage + 1)}>
        {labels.next}
      </Button>
    </div>
  );
}
