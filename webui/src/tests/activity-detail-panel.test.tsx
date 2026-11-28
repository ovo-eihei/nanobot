import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { ActivityDetailGroup } from "@/components/thread/activity/ActivityDetailGroup";
import {
  ActivityDetailPanel,
  type ActivityDetailBlock,
} from "@/components/thread/activity/ActivityDetailPanel";
import { ActivityStep } from "@/components/thread/activity/ActivityStep";

const OUTPUT_LABEL = "Output";

function blocks(id: string): ActivityDetailBlock[] {
  return [{ sections: [{ label: OUTPUT_LABEL, value: `body-${id}` }] }];
}

function shapeScroll(panel: HTMLElement, { height, viewport, top }: {
  height: number;
  viewport: number;
  top: number;
}) {
  Object.defineProperties(panel, {
    scrollHeight: { configurable: true, value: height },
    clientHeight: { configurable: true, value: viewport },
    scrollTop: { configurable: true, writable: true, value: top },
  });
}

it("sticks to the newest output while the reader has not scrolled away", () => {
  const view = render(<ActivityDetailPanel blocks={blocks("a")} />);
  const panel = screen.getByTestId("activity-detail-panel");
  shapeScroll(panel, { height: 400, viewport: 100, top: 0 });

  // New output arrives: still glued to the bottom.
  shapeScroll(panel, { height: 800, viewport: 100, top: 300 });
  view.rerender(<ActivityDetailPanel blocks={[...blocks("a"), ...blocks("b")]} />);
  expect(panel.scrollTop).toBe(700);

  // The reader wheels up inside the panel: later output must not yank them down.
  panel.scrollTop = 100;
  fireEvent.wheel(panel, { deltaY: -100 });
  shapeScroll(panel, { height: 1200, viewport: 100, top: 100 });
  view.rerender(<ActivityDetailPanel blocks={[...blocks("a"), ...blocks("b"), ...blocks("c")]} />);
  expect(panel.scrollTop).toBe(100);
});

it("hands the wheel to the transcript once an edge is reached, and keeps it otherwise", () => {
  render(<ActivityDetailPanel blocks={blocks("a")} />);
  const panel = screen.getByTestId("activity-detail-panel");
  shapeScroll(panel, { height: 400, viewport: 100, top: 300 });
  const parent = panel.parentElement!;
  const seen: number[] = [];
  parent.addEventListener("wheel", (event) => seen.push(event.deltaY));

  // At the bottom edge the delta belongs to the surrounding transcript.
  fireEvent.wheel(panel, { deltaY: 120 });
  expect(seen).toEqual([120]);

  // Mid-content the panel consumes it.
  panel.scrollTop = 150;
  fireEvent.wheel(panel, { deltaY: 120 });
  expect(seen).toEqual([120]);
});

function Row({ label }: { label: string }) {
  return <ActivityStep label={label} panel={<div>{`detail-${label}`}</div>} />;
}

it("opens the newest step, lets a manual pick survive new steps, and resumes following on collapse", () => {
  const view = render(
    <ActivityDetailGroup>
      <Row label="first" />
      <Row label="second" />
    </ActivityDetailGroup>,
  );

  expect(screen.getByText("detail-second")).toBeInTheDocument();
  expect(screen.queryByText("detail-first")).not.toBeInTheDocument();

  // Reader opens an older row by hand: it stays open when a newer step arrives.
  fireEvent.click(screen.getByText("first"));
  expect(screen.getByText("detail-first")).toBeInTheDocument();
  expect(screen.queryByText("detail-second")).not.toBeInTheDocument();

  view.rerender(
    <ActivityDetailGroup>
      <Row label="first" />
      <Row label="second" />
      <Row label="third" />
    </ActivityDetailGroup>,
  );
  expect(screen.getByText("detail-first")).toBeInTheDocument();
  expect(screen.queryByText("detail-third")).not.toBeInTheDocument();

  // Collapsing the manual pick hands the slot back to the tail.
  fireEvent.click(screen.getByText("first"));
  view.rerender(
    <ActivityDetailGroup>
      <Row label="first" />
      <Row label="second" />
      <Row label="third" />
      <Row label="fourth" />
    </ActivityDetailGroup>,
  );
  expect(screen.getByText("detail-fourth")).toBeInTheDocument();
});

it("keeps a folded row folded until a newer step arrives", () => {
  const view = render(
    <ActivityDetailGroup>
      <Row label="first" />
      <Row label="second" />
    </ActivityDetailGroup>,
  );
  expect(screen.getByText("detail-second")).toBeInTheDocument();

  // Folding the tail step must stick: nothing new arrived, so nothing reopens it.
  fireEvent.click(screen.getByText("second"));
  expect(screen.queryByText("detail-second")).not.toBeInTheDocument();
  expect(screen.queryByText("detail-first")).not.toBeInTheDocument();
  view.rerender(
    <ActivityDetailGroup>
      <Row label="first" />
      <Row label="second" />
    </ActivityDetailGroup>,
  );
  expect(screen.queryByText("detail-second")).not.toBeInTheDocument();

  // A later step takes the slot again.
  view.rerender(
    <ActivityDetailGroup>
      <Row label="first" />
      <Row label="second" />
      <Row label="third" />
    </ActivityDetailGroup>,
  );
  expect(screen.getByText("detail-third")).toBeInTheDocument();
});

describe("opening a panel inside the transcript", () => {
  it("holds the tail when a reader at the bottom opens a row by hand", () => {
    const host = document.createElement("div");
    const scroller = document.createElement("div");
    scroller.dataset.testid = "thread-message-region";
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 900 },
      clientHeight: { configurable: true, value: 500 },
      scrollTop: { configurable: true, writable: true, value: 400 },
    });
    host.appendChild(scroller);
    document.body.appendChild(host);

    try {
      render(
        <ActivityDetailGroup>
          <Row label="first" />
          <Row label="second" />
        </ActivityDetailGroup>,
        { container: scroller },
      );
      // The newest step is open on arrival. Growth below the fold (the panel itself)
      // must not strand a reader who was at the tail.
      Object.defineProperty(scroller, "scrollHeight", { configurable: true, value: 1_300 });
      fireEvent.click(screen.getByText("first"));
      expect(scroller.scrollTop).toBe(800);
    } finally {
      document.body.removeChild(host);
    }
  });
});
