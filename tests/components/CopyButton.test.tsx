
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, act } from "@testing-library/react";
import { CopyButton } from "@/components/shared/CopyButton";

describe("CopyButton", () => {
  const writeText = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    writeText.mockReset();

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows only the result of the most recent click", async () => {
    let rejectFirst!: (error: Error) => void;
    let resolveSecond!: () => void;

    writeText
      .mockImplementationOnce(
        () =>
          new Promise<void>((_, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveSecond = resolve;
          }),
      );

    render(<CopyButton text="INVITE123" />);

    const button = screen.getByRole("button", { name: "Copy" });

    fireEvent.click(button);
    fireEvent.click(button);

    await act(async () => {
      resolveSecond();
    });

    expect(screen.getByText("Copied! ✓")).toBeTruthy();

    await act(async () => {
      rejectFirst(new Error("Clipboard failed"));
    });

    expect(screen.getByText("Copied! ✓")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the latest successful confirmation visible for two full seconds", async () => {
    writeText.mockResolvedValue(undefined);

    render(<CopyButton text="INVITE123" />);

    const button = screen.getByRole("button", { name: "Copy" });

    await act(async () => {
      fireEvent.click(button);
    });

    expect(screen.getByText("Copied! ✓")).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

    expect(screen.getByText("Copied! ✓")).toBeTruthy();

    await act(async () => {
      fireEvent.click(button);
    });

    expect(screen.getByText("Copied! ✓")).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

    expect(screen.getByText("Copied! ✓")).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.queryByText("Copied! ✓")).toBeNull();
    expect(button.textContent).toBe("Copy");
  });
});
