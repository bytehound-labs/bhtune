import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CollapsibleSection } from "./ui";
import { PageWithOutline } from "./SectionOutline";

describe("PageWithOutline", () => {
  afterEach(cleanup);

  it("links to visible sections and expands collapsed details before scrolling", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(
      <PageWithOutline
        items={[
          { id: "first", label: "First section" },
          { id: "second", label: "Second section" },
        ]}
      >
        <section data-doc-section="first">First</section>
        <details data-doc-section="second">
          <summary>Second</summary>
          Hidden details
        </details>
      </PageWithOutline>,
    );

    const target = screen.getByText("Hidden details").closest("details");
    expect(target?.hasAttribute("open")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Second section" }));
    expect(target?.hasAttribute("open")).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledWith(
      expect.objectContaining({ block: "start" }),
    );
  });

  it("applies the sticky heading offset to outlined details targets", () => {
    render(
      <PageWithOutline items={[{ id: "section", label: "Section" }]}>
        <CollapsibleSection title="Section" documentationId="section">
          Section
        </CollapsibleSection>
      </PageWithOutline>,
    );
    const target = screen
      .getByRole("heading", { name: "Section" })
      .closest("details");
    expect(target?.style.scrollMarginTop).toBe("7rem");
  });

  it("marks the final visible section active at the document bottom", () => {
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 900,
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 100,
    });
    Object.defineProperty(document.documentElement, "scrollHeight", {
      configurable: true,
      value: 1000,
    });
    render(
      <PageWithOutline
        items={[
          { id: "first", label: "First section" },
          { id: "last", label: "Last section" },
        ]}
      >
        <section data-doc-section="first">First</section>
        <section data-doc-section="last">Last</section>
      </PageWithOutline>,
    );

    fireEvent.scroll(window);
    expect(
      screen
        .getByRole("button", { name: "Last section" })
        .getAttribute("aria-current"),
    ).toBe("location");
  });
});
