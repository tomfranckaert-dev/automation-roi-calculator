/**
 * Vega-Embed integration: loads Vega lazily, embeds specs, and wires cross-view hover highlight and click actions.
 * Highlight rule (DASHBOARD-STANDARD.md): hovering a mark highlights the same process in every view and
 * dims the rest to 30%; nothing disappears.
 */
import type { Spec } from "./charts";

interface VegaView {
  signal(name: string, value?: unknown): VegaView;
  run(): Promise<VegaView> | VegaView;
  addEventListener(type: string, handler: (event: unknown, item: { datum?: Record<string, unknown> } | null | undefined) => void): void;
  finalize(): void;
}

let views: VegaView[] = [];
let highlighted: string | null = null;

/** Highlights one process everywhere (charts and any DOM element marked with data-hl); null clears it. */
export function setHighlight(id: string | null): void {
  if (id === highlighted) return;
  highlighted = id;
  for (const v of views) {
    try { v.signal("hl", id); void v.run(); } catch { /* a view without the "hl" param (e.g. the tornado) is fine */ }
  }
  document.querySelectorAll<HTMLElement>("[data-hl]").forEach((el) => {
    el.classList.toggle("dim", id !== null && el.dataset.hl !== id);
    el.classList.toggle("hl", id !== null && el.dataset.hl === id);
  });
}

/** Frees every embedded chart; call before re-rendering a view. */
export function disposeCharts(): void {
  for (const v of views) { try { v.finalize(); } catch { /* already gone */ } }
  views = [];
  highlighted = null;
}

export interface ChartHandlers {
  /** Called with the datum of a clicked mark. */
  onClick?: (datum: Record<string, unknown>) => void;
  /** Hovering a mark with an `id` highlights that process in all views. */
  highlight?: boolean;
}

export async function embedChart(el: HTMLElement, spec: Spec, handlers: ChartHandlers = {}): Promise<void> {
  const { default: embed } = await import("vega-embed");
  const result = await embed(el, spec as never, { actions: false, renderer: "svg", tooltip: { theme: "light" } });
  const view = result.view as unknown as VegaView;
  if (!el.isConnected) { view.finalize(); return; } // the view was re-rendered while Vega was loading
  views.push(view);
  if (handlers.highlight) {
    view.addEventListener("mouseover", (_e, item) => { const id = item?.datum?.id; if (typeof id === "string") setHighlight(id); });
    view.addEventListener("mouseout", () => setHighlight(null));
  }
  if (handlers.onClick) {
    view.addEventListener("click", (_e, item) => { if (item?.datum) handlers.onClick!(item.datum); });
    makeMarksKeyboardOperable(el, handlers.onClick);
  }
}

interface SceneItem { datum?: Record<string, unknown>; mark?: { marktype?: string } }

/** Keyboard access (DASHBOARD-STANDARD.md): every clickable mark becomes a tab stop; Enter or Space activates it, focus highlights it. */
function makeMarksKeyboardOperable(el: HTMLElement, onClick: (datum: Record<string, unknown>) => void): void {
  const seen = new Set<string>();
  el.querySelectorAll<SVGElement>("svg .role-mark path").forEach((node) => {
    const item = (node as unknown as { __data__?: SceneItem }).__data__;
    const datum = item?.datum;
    const type = item?.mark?.marktype;
    if (!datum || (type !== "symbol" && type !== "rect")) return;
    const fill = node.getAttribute("fill");
    if (!fill || fill === "none" || fill === "transparent") return;
    const key = String(datum.id ?? `${datum.department ?? ""}|${datum.tipProcess ?? datum.label ?? ""}`);
    if (key === "|" || seen.has(key)) return;
    seen.add(key);
    const name = String(datum.tipProcess ?? datum.label ?? datum.department ?? key);
    node.setAttribute("tabindex", "0");
    node.setAttribute("role", "button");
    node.setAttribute("aria-label", `${name}. Press Enter to open.`);
    node.addEventListener("keydown", (e) => {
      const k = (e as KeyboardEvent).key;
      if (k === "Enter" || k === " ") { e.preventDefault(); onClick(datum); }
    });
    if (typeof datum.id === "string") {
      node.addEventListener("focus", () => setHighlight(datum.id as string));
      node.addEventListener("blur", () => setHighlight(null));
    }
  });
}
