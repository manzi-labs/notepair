import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationNodeDatum,
} from "d3-force";
import type { Graph, GraphNode } from "@/notes/graph";

type Dot = GraphNode & SimulationNodeDatum & { r: number };
type Line = { source: Dot; target: Dot };
type Point = { x: number; y: number };
export type GraphColor = "none" | "backlinks" | "links";

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 5;
const LABEL_ZOOM = 0.9;
const clampZoom = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export class GraphCanvas {
  private dots: Dot[] = [];
  private lines: Line[] = [];
  private neighbours = new Map<Dot, Set<Dot>>();
  private shape = "";
  private colorBy: GraphColor = "none";
  private hover?: Dot;
  private grabbed?: Dot;
  private pointers = new Map<number, Point>();
  private moved = false;
  private view = { x: 0, y: 0, k: 1 };
  private fitting = true;
  private size = { width: 0, height: 0 };
  private colors = { dot: "", text: "", accent: "", background: "", font: "" };
  private frame = 0;
  private settling = 0;
  private readonly context: CanvasRenderingContext2D;
  private readonly observer = new ResizeObserver(() => this.resize());
  private readonly listeners = new AbortController();
  private readonly springs = forceLink<Dot, Line>().distance(60);
  private readonly simulation = forceSimulation<Dot>()
    .force("links", this.springs)
    .force("repel", forceManyBody<Dot>().strength(-140).distanceMax(500))
    .force("x", forceX<Dot>().strength(0.06))
    .force("y", forceY<Dot>().strength(0.06))
    .force("collide", forceCollide<Dot>((d) => d.r + 4))
    .on("tick", () => {
      this.fit(0.15);
      this.redraw();
    })
    .stop();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onOpen: (node: GraphNode) => void,
  ) {
    this.context = canvas.getContext("2d")!;
    const { signal } = this.listeners;
    canvas.addEventListener("pointerdown", (e) => this.down(e), { signal });
    canvas.addEventListener("pointermove", (e) => this.move(e), { signal });
    canvas.addEventListener("pointerup", (e) => this.up(e), { signal });
    canvas.addEventListener("pointercancel", (e) => this.up(e), { signal });
    canvas.addEventListener("pointerleave", () => this.point(undefined), { signal });
    canvas.addEventListener("wheel", (e) => this.wheel(e), { signal, passive: false });
    this.recolor();
    this.resize();
    this.observer.observe(canvas);
  }

  destroy() {
    this.simulation.stop();
    this.observer.disconnect();
    this.listeners.abort();
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.settling);
  }

  setGraph({ nodes, links }: Graph) {
    const known = new Map(this.dots.map((d) => [d.id, d]));
    const first = !known.size;
    const byId = new Map<string, Dot>();
    this.dots = nodes.map((node) => {
      const r = 4 + Math.min(10, 1.6 * Math.sqrt(node.backlinks));
      const dot: Dot = Object.assign(known.get(node.id) ?? { ...node, r }, { missing: undefined }, node, { r });
      byId.set(node.id, dot);
      return dot;
    });
    this.lines = links.map((l) => ({ source: byId.get(l.source)!, target: byId.get(l.target)! }));
    this.neighbours = new Map(this.dots.map((d) => [d, new Set<Dot>()]));
    for (const { source, target } of this.lines) {
      this.neighbours.get(source)!.add(target);
      this.neighbours.get(target)!.add(source);
    }
    if (this.hover && byId.get(this.hover.id) !== this.hover) this.hover = undefined;
    if (this.grabbed && byId.get(this.grabbed.id) !== this.grabbed) this.grabbed = undefined;

    const shape = JSON.stringify([nodes.map((n) => n.id), links]);
    if (shape === this.shape) return this.redraw();
    this.shape = shape;
    for (const dot of this.dots) {
      if (first || dot.x !== undefined) continue;
      const near = [...this.neighbours.get(dot)!].find((d) => d.x !== undefined);
      if (near) Object.assign(dot, { x: near.x! + Math.random() * 20 - 10, y: near.y! + Math.random() * 20 - 10 });
    }
    this.simulation.nodes(this.dots);
    this.springs.links(this.lines);
    this.simulation.alpha(first ? 1 : 0.3);
    if (reducedMotion()) this.settle();
    else this.simulation.restart();
  }

  private settle() {
    cancelAnimationFrame(this.settling);
    this.simulation.stop();
    const end = performance.now() + 12;
    while (this.simulation.alpha() > this.simulation.alphaMin()) {
      this.simulation.tick();
      if (performance.now() > end) {
        this.settling = requestAnimationFrame(() => this.settle());
        return;
      }
    }
    this.fit();
    this.redraw();
  }

  setColorBy(colorBy: GraphColor) {
    this.colorBy = colorBy;
    this.redraw();
  }

  refit() {
    this.fitting = true;
    if (this.simulation.alpha() <= this.simulation.alphaMin()) this.fit();
    this.redraw();
  }

  recolor() {
    const style = getComputedStyle(this.canvas);
    const read = (name: string) => style.getPropertyValue(name).trim();
    this.colors = {
      dot: read("--muted-foreground"),
      text: read("--foreground"),
      accent: read("--syn-heading"),
      background: read("--background"),
      font: style.fontFamily,
    };
    this.redraw();
  }

  private resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    this.view.x += (width - this.size.width) / 2;
    this.view.y += (height - this.size.height) / 2;
    this.size = { width, height };
    this.canvas.width = Math.round(width * devicePixelRatio);
    this.canvas.height = Math.round(height * devicePixelRatio);
    this.fit();
    this.draw();
  }

  private fit(amount = 1) {
    if (!this.fitting || !this.dots.length || !this.size.width) return;
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { x = 0, y = 0 } of this.dots) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const { width, height } = this.size;
    const room = 100;
    const k = Math.min(1.5, clampZoom(Math.min((width - room) / (right - left || 1), (height - room) / (bottom - top || 1))));
    const x = width / 2 - ((left + right) / 2) * k;
    const y = height / 2 - ((top + bottom) / 2) * k;
    const { view } = this;
    view.x += (x - view.x) * amount;
    view.y += (y - view.y) * amount;
    view.k += (k - view.k) * amount;
  }

  private redraw() {
    if (!this.frame) this.frame = requestAnimationFrame(() => this.draw());
  }

  private draw() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    const { context: c, view, size, colors, hover, colorBy } = this;
    const near = hover && this.neighbours.get(hover);
    const lit = (d: Dot) => !hover || d === hover || near!.has(d);

    c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    c.clearRect(0, 0, size.width, size.height);
    c.translate(view.x, view.y);
    c.scale(view.k, view.k);

    const stroke = (lines: Line[], color: string, alpha: number) => {
      c.beginPath();
      for (const { source, target } of lines) {
        c.moveTo(source.x!, source.y!);
        c.lineTo(target.x!, target.y!);
      }
      c.strokeStyle = color;
      c.globalAlpha = alpha;
      c.lineWidth = 1 / view.k;
      c.stroke();
    };
    stroke(this.lines, colors.dot, hover ? 0.12 : 0.4);
    if (hover) stroke(this.lines.filter((l) => l.source === hover || l.target === hover), colors.accent, 0.9);

    const fill = (dots: Dot[], color: string, alpha: number) => {
      c.beginPath();
      for (const { x, y, r } of dots) {
        c.moveTo(x! + r, y!);
        c.arc(x!, y!, r, 0, 2 * Math.PI);
      }
      c.globalAlpha = 1;
      c.fillStyle = colors.background;
      c.fill();
      c.globalAlpha = alpha;
      c.fillStyle = color;
      c.fill();
    };
    const plain = this.dots.filter((d) => d !== hover);
    fill(plain.filter((d) => !lit(d)), colors.dot, 0.2);
    fill(plain.filter((d) => lit(d) && d.missing), colors.dot, 0.4);
    fill(plain.filter((d) => lit(d) && !d.missing), colors.dot, 1);
    if (colorBy !== "none") {
      const most = this.dots.reduce((max, d) => Math.max(max, d[colorBy]), 1);
      c.fillStyle = colors.accent;
      for (const dot of plain) {
        if (!dot[colorBy]) continue;
        c.globalAlpha = Math.sqrt(dot[colorBy] / most) * (!lit(dot) ? 0.2 : dot.missing ? 0.4 : 1);
        c.beginPath();
        c.arc(dot.x!, dot.y!, dot.r, 0, 2 * Math.PI);
        c.fill();
      }
    }
    if (hover) fill([hover], colors.accent, 1);

    c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    c.font = `12px ${colors.font}`;
    c.textAlign = "center";
    c.textBaseline = "top";
    c.fillStyle = colors.text;
    const fade = Math.min(1, Math.max(0, (view.k - LABEL_ZOOM) / 0.3 + 0.4));
    for (const dot of this.dots) {
      const always = hover && lit(dot);
      const alpha = always ? 1 : view.k < LABEL_ZOOM ? 0 : fade * (hover ? 0.15 : dot.missing ? 0.5 : 0.85);
      if (!alpha) continue;
      const x = view.x + dot.x! * view.k;
      const y = view.y + (dot.y! + dot.r) * view.k + 4;
      if (x < -100 || x > size.width + 100 || y < -20 || y > size.height) continue;
      c.globalAlpha = alpha;
      c.fillText(dot.title.length > 32 ? dot.title.slice(0, 31) + "…" : dot.title, x, y);
    }
    c.globalAlpha = 1;
  }

  private at(e: MouseEvent): Point {
    const { left, top } = this.canvas.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  }
  private hit({ x, y }: Point, touch: boolean) {
    const { view } = this;
    let best: Dot | undefined;
    let nearest = Infinity;
    for (const dot of this.dots) {
      const distance = Math.hypot(view.x + dot.x! * view.k - x, view.y + dot.y! * view.k - y);
      if (distance < nearest && distance < Math.max(dot.r * view.k + 3, touch ? 20 : 8)) [best, nearest] = [dot, distance];
    }
    return best;
  }
  private point(dot: Dot | undefined) {
    if (dot === this.hover) return;
    this.hover = dot;
    this.canvas.style.cursor = dot ? "pointer" : "";
    this.redraw();
  }
  private zoom({ x, y }: Point, factor: number) {
    const { view } = this;
    const k = clampZoom(view.k * factor);
    view.x = x - ((x - view.x) * k) / view.k;
    view.y = y - ((y - view.y) * k) / view.k;
    view.k = k;
    this.fitting = false;
    this.redraw();
  }
  private release() {
    if (this.grabbed) this.grabbed.fx = this.grabbed.fy = null;
    this.grabbed = undefined;
    this.simulation.alphaTarget(0);
  }

  private down(e: PointerEvent) {
    if (e.button !== 0) return;
    this.canvas.setPointerCapture(e.pointerId);
    const point = this.at(e);
    this.pointers.set(e.pointerId, point);
    if (this.pointers.size > 1) {
      this.release();
      this.point(undefined);
      this.moved = true;
      return;
    }
    this.moved = false;
    this.grabbed = this.hit(point, e.pointerType !== "mouse");
    this.point(this.grabbed);
  }

  private move(e: PointerEvent) {
    const point = this.at(e);
    const last = this.pointers.get(e.pointerId);
    if (!last) {
      if (!this.pointers.size) this.point(this.hit(point, false));
      return;
    }
    if (!this.moved && Math.hypot(point.x - last.x, point.y - last.y) < (e.pointerType === "mouse" ? 4 : 10)) return;
    this.moved = true;
    this.fitting = false;
    this.pointers.set(e.pointerId, point);
    const { view, grabbed } = this;
    if (grabbed) {
      grabbed.fx = (point.x - view.x) / view.k;
      grabbed.fy = (point.y - view.y) / view.k;
      if (reducedMotion()) Object.assign(grabbed, { x: grabbed.fx, y: grabbed.fy });
      else this.simulation.alphaTarget(0.3).restart();
    } else {
      const share = this.pointers.size > 1 ? 0.5 : 1;
      view.x += (point.x - last.x) * share;
      view.y += (point.y - last.y) * share;
      const other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const middle = { x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 };
        const before = Math.hypot(last.x - other.x, last.y - other.y);
        if (before) this.zoom(middle, Math.hypot(point.x - other.x, point.y - other.y) / before);
      }
    }
    this.redraw();
  }

  private up(e: PointerEvent) {
    if (!this.pointers.delete(e.pointerId)) return;
    const { grabbed } = this;
    this.release();
    if (e.pointerType !== "mouse") this.point(undefined);
    if (grabbed && !this.moved && e.type === "pointerup") this.onOpen(grabbed);
  }

  private wheel(e: WheelEvent) {
    e.preventDefault();
    const pixels = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
    this.zoom(this.at(e), Math.exp(-pixels * (e.ctrlKey ? 0.01 : 0.0015)));
  }
}
