import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";

import { ReasoningRow } from "@/components/thread/activity/ReasoningRow";

it("reveals the full reasoning text in an inline panel on click and keyboard", async () => {
  const user = userEvent.setup();
  const text = 'The user is saying "hi" again. I should respond in Chinese, concisely and in a friendly manner.';
  render(<ReasoningRow text={text} streaming={false} />);
  const toggle = screen.getByTestId("activity-toggle");

  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByTestId("activity-detail-panel")).not.toBeInTheDocument();

  await user.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByTestId("activity-detail-panel")).toHaveTextContent(text);

  await user.click(toggle);
  expect(screen.queryByTestId("activity-detail-panel")).not.toBeInTheDocument();

  // The row is a real button, so the keyboard path is the same control.
  expect(toggle).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(screen.getByTestId("activity-detail-panel")).toHaveTextContent(text);
});

it("bounds reasoning text without repainting a truncated label and keeps the open panel current", async () => {
  const user = userEvent.setup();
  const text = "A long reasoning paragraph. ".repeat(2_000) + "original tail";
  const { container, rerender } = render(<ReasoningRow text={text} streaming />);
  const line = screen.getByTestId("activity-line");

  expect(line.textContent).toBe(text.slice(0, 512) + "…");
  expect(container.querySelector("[data-sheen-text]")).toBeNull();
  expect(screen.getByTestId("activity-reasoning-marker")).toHaveAttribute("data-state", "thinking");

  await user.click(screen.getByTestId("activity-toggle"));
  expect(screen.getByTestId("activity-detail-panel")).toHaveTextContent(text);

  rerender(<ReasoningRow text={text + " latest tail"} streaming />);
  expect(screen.getByTestId("activity-detail-panel")).toHaveTextContent(text + " latest tail");
  expect(line.textContent).toBe(text.slice(0, 512) + "…");
});

it("keeps the existing text animation for short active reasoning", () => {
  const { container } = render(<ReasoningRow text="Short active reasoning" streaming />);
  expect(container.querySelector("[data-sheen-text]")).toHaveAttribute("data-sheen-text", "Short active reasoning");
});

it("does not split a surrogate pair at the reasoning preview boundary", () => {
  render(<ReasoningRow text={"x".repeat(511) + "🚀 tail"} streaming />);
  expect(screen.getByTestId("activity-line").textContent).toBe("x".repeat(511) + "…");
});
