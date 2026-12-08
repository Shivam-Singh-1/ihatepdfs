import React, { useEffect, useRef, useState } from "react";
import { Workers } from "./pool";
export function PageEditor({
  file,
  count,
  order,
  turns,
  onOrder,
  onTurn,
}: {
  file: Blob;
  count: number;
  order: string;
  turns: Record<number, number>;
  onOrder: (s: string) => void;
  onTurn: (n: number) => void;
}) {
  const [open, setOpen] = useState(false),
    [start, setStart] = useState(0),
    [tick, refresh] = useState(0),
    [error, fail] = useState("");
  const cache = useRef(new Map<number, string>()),
    drag = useRef<number | null>(null);
  const numbers: number[] = [];
  for (const part of (order || "1-" + count).split(",")) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
    if (!m) continue;
    const a = +m[1],
      b = +(m[2] || m[1]);
    if (a < 1 || b > count || a > b) continue;
    for (let n = a; n <= b; n++) numbers.push(n);
  }
  const offset = Math.min(start, Math.max(0, numbers.length - 1)),
    visible = numbers.slice(offset, offset + 6),
    key = visible.join(",");
  useEffect(
    () => () => {
      for (const url of cache.current.values()) URL.revokeObjectURL(url);
      cache.current.clear();
    },
    [],
  );
  useEffect(() => {
    if (!open) return;
    let active = true;
    const workers = new Workers();
    const missing = visible.filter((n) => !cache.current.has(n));
    if (missing.length)
      workers
        .call(
          {
            action: "render",
            file,
            dpi: 20,
            indices: missing.map((n) => n - 1),
          },
          (m) => {
            if (!active || !m.data) return;
            const c = cache.current;
            c.set(
              m.page + 1,
              URL.createObjectURL(new Blob([m.data], { type: "image/jpeg" })),
            );
            if (c.size > 40) {
              const first = c.keys().next().value!;
              URL.revokeObjectURL(c.get(first)!);
              c.delete(first);
            }
            refresh((t) => t + 1);
          },
        )
        .catch((e) => {
          if (active) fail(e.message);
        });
    return () => {
      active = false;
      workers.cancel();
    };
  }, [open, key, file]);
  function move(a: number, b: number) {
    if (a < 0 || b < 0 || a >= numbers.length || b >= numbers.length) return;
    const next = numbers.slice();
    next.splice(b, 0, next.splice(a, 1)[0]);
    onOrder(next.join(","));
  }
  return (
    <div className="editor">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Close page preview" : "Arrange individual pages"}
      </button>
      {open && (
        <>
          <div className="pagewindow" data-revision={tick}>
            {visible.map((n, index) => (
              <div
                className="pagetile"
                key={n + "-" + index}
                draggable
                onDragStart={(e) => {
                  e.stopPropagation();
                  drag.current = offset + index;
                  e.dataTransfer.setData("text/plain", String(offset + index));
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (drag.current !== null) move(drag.current, offset + index);
                  drag.current = null;
                }}
              >
                <div className="thumb">
                  {cache.current.get(n) && (
                    <img
                      alt={"Preview of page " + n}
                      src={cache.current.get(n)}
                      style={{
                        transform: "rotate(" + (turns[n] || 0) + "deg)",
                      }}
                    />
                  )}
                </div>
                <strong>Page {n}</strong>
                <div>
                  <button
                    aria-label={"Move page " + n + " earlier"}
                    disabled={!offset && !index}
                    onClick={() => move(offset + index, offset + index - 1)}
                  >
                    ←
                  </button>
                  <button
                    aria-label={"Move page " + n + " later"}
                    disabled={offset + index === numbers.length - 1}
                    onClick={() => move(offset + index, offset + index + 1)}
                  >
                    →
                  </button>
                  <button
                    aria-label={"Rotate page " + n}
                    onClick={() => onTurn(n)}
                  >
                    ↻
                  </button>
                </div>
              </div>
            ))}
          </div>
          {numbers.length > 6 && (
            <div className="options">
              <button
                disabled={!offset}
                onClick={() => setStart(Math.max(0, offset - 6))}
              >
                Previous pages
              </button>
              <button
                disabled={offset + 6 >= numbers.length}
                onClick={() => setStart(offset + 6)}
              >
                Next pages
              </button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}
