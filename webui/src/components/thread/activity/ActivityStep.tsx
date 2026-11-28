import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { StreamingLabelSheen } from "@/components/ui/streaming-label-sheen";
import { formControlFocusClassName } from "@/components/ui/form-control";
import { HoverHint, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useActivityDetailGroup } from "./ActivityDetailGroup";
import { THREAD_NEAR_BOTTOM_PX } from "../thread-motion";
import { cn } from "@/lib/utils";

/** The transcript's own scrolling surface, which a panel can grow inside. */
const THREAD_SCROLLER_SELECTOR = "[data-testid=thread-message-region]";

export type ActivityStepTone = "neutral" | "active" | "success" | "error";

export interface ActivityStepProps {
  icon?: LucideIcon;
  marker?: ReactNode;
  markerLabel?: string;
  showMarker?: boolean;
  label: ReactNode;
  detail?: string;
  detailClassName?: string;
  tooltipContent?: ReactNode;
  /**
   * Full-content body revealed when the row is activated. Setting it turns the row into
   * a button and drops the hover tooltip: a reader who can open a panel should not have
   * to discover a second, floating way to read the same text.
   */
  panel?: ReactNode;
  panelLabel?: string;
  ariaLabel?: string;
  active?: boolean;
  animateLabel?: boolean;
  tone?: ActivityStepTone;
  className?: string;
  contentClassName?: string;
  labelClassName?: string;
  markerClassName?: string;
  style?: CSSProperties;
}

export function ActivityStep({
  icon: Icon,
  marker,
  markerLabel,
  showMarker = true,
  label,
  detail,
  detailClassName,
  tooltipContent,
  panel,
  panelLabel,
  ariaLabel,
  active = false,
  animateLabel = true,
  tone = active ? "active" : "neutral",
  className,
  contentClassName,
  labelClassName,
  markerClassName,
  style,
}: ActivityStepProps) {
  const lineRef = useRef<HTMLDivElement>(null);
  const [hintOpen, setHintOpen] = useState(false);
  const [localPanelOpen, setLocalPanelOpen] = useState(false);
  // Last reading distance to the transcript tail, sampled while this row was closed.
  const tailDistanceRef = useRef<number | null>(null);
  const wasPanelOpenRef = useRef(false);
  const panelId = useId();
  const group = useActivityDetailGroup();
  const expandable = panel !== undefined;
  // Inside an activity group the single open slot lives in the group; standalone
  // rows (tests, previews) keep their own toggle.
  const panelOpen = group ? group.openKey === panelId : localPanelOpen;
  const togglePanel = () => {
    if (group) group.toggle(panelId);
    else setLocalPanelOpen((current) => !current);
  };
  useEffect(() => {
    if (!expandable || !group) return;
    return group.register(panelId);
  }, [expandable, group, panelId]);
  // Opening a panel makes the transcript taller without any scroll of its own, so the
  // reader can end up stranded above the tail they were following. When the row was
  // sitting at the tail just before it opened, hold the tail instead of leaving them
  // behind. Closing never pulls anyone anywhere.
  useLayoutEffect(() => {
    const scroller = lineRef.current?.closest<HTMLElement>(THREAD_SCROLLER_SELECTOR);
    if (!scroller) return;
    const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
    if (wasPanelOpenRef.current !== panelOpen && panelOpen
      && tailDistanceRef.current !== null
      && tailDistanceRef.current <= THREAD_NEAR_BOTTOM_PX) {
      scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
    }
    wasPanelOpenRef.current = panelOpen;
    tailDistanceRef.current = distance;
  }, [panelOpen]);
  const textLabel = typeof label === "string" ? [label, detail].filter(Boolean).join("\n") : undefined;
  const activityMarker = (
    <span
      data-activity-marker=""
      className={cn(
        "flex h-5 w-[1.125rem] shrink-0 items-start justify-center pt-[3px]",
        markerLabel && ["rounded-sm", formControlFocusClassName],
      )}
      aria-hidden={markerLabel ? undefined : true}
      role={markerLabel ? "img" : undefined}
      aria-label={markerLabel}
      tabIndex={markerLabel ? 0 : undefined}
    >
      {marker ?? (
        <span
          className={cn(
            "grid h-3.5 w-3.5 place-items-center transition-colors",
            tone === "error" ? "text-destructive/[0.78]" : "text-muted-foreground",
            markerClassName,
          )}
        >
          {Icon ? <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> : null}
        </span>
      )}
    </span>
  );
  const line = (
    <div
      ref={lineRef}
      data-testid="activity-line"
      tabIndex={typeof label === "string" && !expandable ? 0 : undefined}
      aria-label={detail && typeof label === "string" ? `${label}, ${detail}` : undefined}
      className={cn(
        "flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap",
        expandable ? "cursor-pointer" : formControlFocusClassName,
      )}
    >
      <span className={cn("flex min-w-0 flex-1 items-baseline", detail && "gap-2")}>
        <StreamingLabelSheen
          active={active && animateLabel}
          className={cn(
            "min-w-0 truncate font-medium",
            detail ? "max-w-[70%] shrink-0" : "flex-1",
            tone === "error" ? "text-destructive/[0.78]" : "text-muted-foreground",
            labelClassName,
          )}
        >
          {label}
        </StreamingLabelSheen>
        {detail ? (
          <>
            {" "}
            <span className={cn("min-w-0 flex-1 truncate font-normal text-muted-foreground", detailClassName)}>{detail}</span>
          </>
        ) : null}
      </span>
    </div>
  );

  return (
    <div
      data-testid="activity-step"
      aria-label={ariaLabel}
      className={cn(
        "relative grid min-w-0 py-0.5 text-[13px] leading-5",
        showMarker ? "grid-cols-[1.125rem_minmax(0,1fr)] gap-2" : "grid-cols-1",
        className,
      )}
      style={style}
    >
      {showMarker ? markerLabel ? (
        <HoverHint content={markerLabel}>{activityMarker}</HoverHint>
      ) : activityMarker : null}
      <div className={cn("min-w-0", contentClassName)}>
        {expandable ? (
          <>
            <button
              type="button"
              data-testid="activity-toggle"
              aria-expanded={panelOpen}
              aria-controls={panelId}
              onClick={togglePanel}
              className={cn(
                "w-full min-w-0 appearance-none rounded-sm bg-transparent text-left",
                formControlFocusClassName,
              )}
            >
              {line}
            </button>
            {panelOpen ? (
              <div id={panelId} role="region" aria-label={panelLabel} className="mt-1 min-w-0">
                {panel}
              </div>
            ) : null}
          </>
        ) : typeof label === "string" ? (
          <TooltipProvider>
            <Tooltip open={hintOpen} onOpenChange={(open) => {
              const truncated = Array.from(lineRef.current?.querySelectorAll<HTMLElement>(".truncate") ?? [])
                .some((element) => element.scrollWidth > element.clientWidth);
              setHintOpen(open && (truncated || tooltipContent !== undefined && tooltipContent !== textLabel));
            }}>
              <TooltipTrigger asChild>{line}</TooltipTrigger>
              <TooltipContent side="top" className="max-w-[min(32rem,calc(100vw-2rem))] whitespace-pre-wrap break-words">
                {tooltipContent ?? textLabel}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : line}
      </div>
    </div>
  );
}
