import { useEffect, useLayoutEffect, useRef } from "react";

import { redactActivityText } from "./activity-text";
import { cn } from "@/lib/utils";

/** Longest single rendered value. Beyond it the panel says so instead of freezing layout. */
const MAX_SECTION_CHARS = 20_000;

export interface ActivityDetailSection {
  label: string;
  value: string;
  /** "prose" renders reasoning text in the reading font; defaults to monospace. */
  kind?: "code" | "prose";
}

export interface ActivityDetailBlock {
  /** Sub-heading for one step when a run groups several calls. */
  heading?: string;
  sections: ActivityDetailSection[];
}

/**
 * Serialize whatever the gateway put in `arguments` / `result`: plain strings stay
 * readable (they usually are command output), structured values become indented JSON.
 *
 * Everything leaves through `redactActivityText` here. The activity surface has a hard
 * invariant that no credential appears in it, expanded panels included, so redaction
 * belongs at the single place that turns payloads into text.
 */
export function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return truncate(redactActivityText(value.trim()));
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return truncate(redactActivityText(JSON.stringify(value, null, 2)));
  } catch {
    // Cyclic or exotic payloads: show the type rather than throwing during render.
    return truncate(redactActivityText(String(value)));
  }
}

function truncate(text: string): string {
  if (text.length <= MAX_SECTION_CHARS) return text;
  return `${text.slice(0, MAX_SECTION_CHARS)}\n…${text.length - MAX_SECTION_CHARS} more characters`;
}

/**
 * The body of an expanded activity row: full arguments and full output, in one inline
 * control, instead of a floating hover card that disappears when the pointer moves.
 */
export function ActivityDetailPanel({
  blocks,
  className,
}: {
  blocks: ActivityDetailBlock[];
  className?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  // Streaming output appends to the bottom: stay there while the reader has not
  // scrolled away, exactly like the transcript's own follow behaviour.
  const stickToLatestRef = useRef(true);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToLatestRef.current) return;
    el.scrollTop = el.scrollHeight - el.clientHeight;
  }, [blocks]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      const downwards = event.deltaY > 0;
      const atTop = el.scrollTop <= 1;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      // At an edge the delta belongs to the surrounding transcript: let it bubble
      // instead of stranding the reader inside one box.
      if (downwards ? atBottom : atTop) return;
      event.stopPropagation();
      if (!downwards) stickToLatestRef.current = false;
    };
    el.addEventListener("wheel", onWheel, { passive: true });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div
      ref={scrollRef}
      data-testid="activity-detail-panel"
      data-thread-internal-scroll=""
      className={cn(
        "flex max-h-72 flex-col gap-2.5 overflow-y-auto rounded-md border border-border/60 bg-muted/40 px-2.5 py-2",
        className,
      )}
    >
      {blocks.map((block, index) => (
        <div key={`${block.heading ?? ""}:${index}`} className="min-w-0">
          {block.heading ? (
            <p className="mb-1 min-w-0 truncate text-[11px] font-medium text-muted-foreground">
              {block.heading}
            </p>
          ) : null}
          {block.sections.map((section) => (
            <div key={section.label} className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground/80">
                {section.label}
              </p>
              <pre
                className={cn(
                  "mt-0.5 whitespace-pre-wrap break-words text-[12px] leading-[1.45] text-foreground/85",
                  section.kind === "prose"
                    ? "font-sans text-[12.5px] leading-[1.6]"
                    : "font-mono",
                )}
              >
                {section.value}
              </pre>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
