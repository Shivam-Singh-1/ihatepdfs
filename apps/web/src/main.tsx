import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { create } from "zustand";
import { tools } from "./data.mjs";
import { icon } from "./icons.mjs";
import {
  limits,
  size,
  preflight,
  stage,
  newJob,
  clean,
  reaper,
  root,
} from "./jobs";
import { Workers } from "./pool";


import { PageEditor } from "./PageEditor";
const node = document.querySelector<HTMLElement>("#workspace");
if (node) createRoot(node).render(<Workspace tool={node.dataset.tool!} />);
const useQueue = create<{ items: any[]; set: (items: any[]) => void }>(
  (set) => ({ items: [], set: (items) => set({ items }) }),
);
function Workspace({ tool }: { tool: string }) {
  const { items, set } = useQueue(),
    itemsRef = useRef(items);
  itemsRef.current = items;
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [percent, progress] = useState(0),
    [result, setResult] = useState<any>(null),
    [drag, setDrag] = useState(false);
  const registry = useRef(new Map()),
    workers = useRef(new Workers()),
    job = useRef<Awaited<ReturnType<typeof newJob>> | null>(null),
    epoch = useRef(0),
    locked = useRef(false),
    output = useRef<Blob | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const passwordReply = useRef<((value: string | null) => void) | null>(null);
  const [passwordFor, askPassword] = useState("");
  function reply(value: string | null) {
    passwordReply.current?.(value);
    passwordReply.current = null;
    askPassword("");
  }
  const images = tool === "jpg-to-pdf",
    multi = images || tool === "merge-pdf";
  const [settings, setSettings] = useState({
    preset: "lossless",
    mode: "Page ranges",
    range: "1",
    chunk: "2",
    paper: "A4",
    orientation: "Auto",
    margin: "12",
    dpi: "150",
  });
  const opt = (k: string, v: string) => setSettings((s) => ({ ...s, [k]: v }));
  const clearResult = () => {
    if (result) URL.revokeObjectURL(result.url);
    setResult(null);
    output.current = null;
  };
  async function clear() {
    ++epoch.current;
    reply(null);
    workers.current.cancel();
    locked.current = true;
    setBusy("Clearing files");
    set([]);
    registry.current.clear();
    clearResult();
    setError("");
    progress(0);
    const j = job.current;
    job.current = null;
    try {
      if (j?.id) await clean(j.id);
    } finally {
      j?.release();
      locked.current = false;
      setBusy("");
    }
  }
  async function add(files: File[]) {
    if (locked.current || !files.length) return;
    locked.current = true;
    const stamp = epoch.current;
    const added: any[] = [];
    const staged: string[] = [];
    const current = itemsRef.current;
    setError("");
    setBusy("Checking files");
    progress(0);
    try {
      if (current.length + files.length > (multi ? 20 : 1))
        throw Error(
          multi
            ? "Choose up to 20 files per batch."
            : "This tool takes one PDF. Clear the current file first.",
        );
      for (const f of files)
        if (!(images ? /\.(jpe?g|png|webp)$/i : /\.pdf$/i).test(f.name))
          throw Error(
            "Choose " +
              (images ? "JPG, PNG or WebP images." : "PDF documents."),
          );
      await preflight(
        files,
        [...current, ...files].reduce((n, f) => n + f.size, 0),
      );
      if (stamp !== epoch.current) return;
      if (!job.current) {
        const j = await newJob();
        if (stamp !== epoch.current) {
          await clean(j.id);
          j.release();
          return;
        }
        job.current = j;
      }
      const dir = job.current.dir;
      for (const f of files) {
        if (stamp !== epoch.current) return;
        const id = crypto.randomUUID(),
          file = await stage(dir, id, f);
        staged.push(id);
        let count = 1,
          password = "",
          renderFile;
        if (!images) {
          while (true) {
            try {
              const r = await workers.current.call({
                action: "inspect",
                file,
                password,
              });
              count = r.count;
              renderFile = r.unlocked;
              break;
            } catch (e) {
              if ((e as Error).message !== "PASSWORD_REQUIRED") throw e;
              const p = await new Promise<string | null>((resolve) => {
                passwordReply.current = resolve;
                askPassword(f.name);
              });
              if (p === null) throw Error("Password entry cancelled.");
              password = p;
            }
          }
          if (tool === "pdf-to-jpg" && count > limits.pages)
            throw Error(
              "This PDF has " +
                count +
                " pages. Split it into groups of " +
                limits.pages +
                " pages or fewer on this device.",
            );
        }
        if (stamp !== epoch.current) return;
        registry.current.set(id, { file, password, renderFile });
        added.push({
          id,
          name: f.name,
          size: f.size,
          count,
          rotation: "0",
          order: "",
        });
      }
      clearResult();
      set([...current, ...added]);
    } catch (e) {
      if (stamp === epoch.current) {
        setError((e as Error).message);
        for (const id of staged) {
          registry.current.delete(id);
          await job.current?.dir?.removeEntry(id).catch(() => {});
        }
      }
    } finally {
      if (stamp === epoch.current) {
        setBusy("");
        locked.current = false;
      }
    }
  }
  useEffect(() => {
    void reaper().catch(() => {});
    const value = sessionStorage.getItem("ihatepdfs-handoff");
    if (!value) return;
    sessionStorage.removeItem("ihatepdfs-handoff");
    (async () => {
      const h = JSON.parse(value);
      try {
        const d = await (await root()).getDirectoryHandle(h.id);
        const f = await (await d.getFileHandle("handoff")).getFile();
        await add([new File([f], h.name, { type: "application/pdf" })]);
      } finally {
        await clean(h.id);
      }
    })().catch((e) => setError(e.message));
  }, []);
  async function run() {
    if (locked.current) return;
    locked.current = true;
    setBusy("Processing");
    setError("");
    clearResult();
    progress(0);
    const stamp = epoch.current;
    try {
      const entries = items.map((i) => ({
        ...i,
        ...registry.current.get(i.id),
      }));
      const r =
        tool === "pdf-to-jpg"
          ? await workers.current.render(
              entries[0],
              Number(settings.dpi),
              job.current?.dir,
              progress,
            )
          : await workers.current.call(
              {
                tool,
                items: entries,
                settings,
                outputLimit: limits.batch * 1e6,
              },
              (m) => progress(m.progress),
            );
      if (stamp !== epoch.current) return;
      const file =
        tool === "pdf-to-jpg"
          ? r.file
          : await stage(job.current?.dir, "result", r.file);
      if (stamp !== epoch.current) return;
      output.current = file;
      setResult({
        url: URL.createObjectURL(file),
        name: r.name,
        size: file.size,
      });
      progress(100);
    } catch (e) {
      if (stamp === epoch.current) setError((e as Error).message);
    } finally {
      if (stamp === epoch.current) {
        locked.current = false;
        setBusy("");
      }
    }
  }
  async function next(path: string) {
    if (!job.current?.dir || !output.current || locked.current) return;
    locked.current = true;
    setBusy("Preparing file");
    try {
      await stage(job.current.dir, "handoff", output.current);
      sessionStorage.setItem(
        "ihatepdfs-handoff",
        JSON.stringify({ id: job.current.id, name: result.name }),
      );
      location.assign("/" + path + "/");
    } catch (e) {
      setError((e as Error).message);
      locked.current = false;
      setBusy("");
    }
  }
  function edit(id: string, k: string, v: any) {
    clearResult();
    set(items.map((i) => (i.id === id ? { ...i, [k]: v } : i)));
  }
  function move(i: number, j: number) {
    if (i === j || j < 0 || j >= items.length) return;
    const list = items.slice();
    list.splice(j, 0, list.splice(i, 1)[0]);
    clearResult();
    set(list);
  }
  const select = (
    label: string,
    k: keyof typeof settings,
    options: string[][],
  ) => (
    <label>
      {label}
      <select
        value={settings[k]}
        onChange={(e) => {
          clearResult();
          opt(k, e.target.value);
        }}
      >
        {options.map(([v, t]) => (
          <option value={v} key={v}>
            {t || v}
          </option>
        ))}
      </select>
    </label>
  );
  const simple = (xs: string[]) => xs.map((x) => [x, x]);
  return (
    <div className="workarea">
      <>
        {passwordFor && (
          <form
            className="password"
            onSubmit={(e) => {
              e.preventDefault();
              reply(String(new FormData(e.currentTarget).get("password")));
            }}
          >
            <label>
              Document password for {passwordFor}
              <input
                name="password"
                type="password"
                autoFocus
                autoComplete="off"
                required
              />
            </label>
            <button className="btn">Unlock PDF</button>
            <button type="button" onClick={() => reply(null)}>
              Cancel
            </button>
          </form>
        )}
      </>
      <input
        hidden
        ref={picker}
        type="file"
        multiple={multi}
        accept={
          images ? "image/jpeg,image/png,image/webp" : ".pdf,application/pdf"
        }
        onChange={(e) => {
          void add(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
      <div
        className={"drop" + (drag ? " over" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void add(Array.from(e.dataTransfer.files));
        }}
      >
        <span
          className="uploadicon"
          dangerouslySetInnerHTML={{ __html: icon("upload", 30) }}
        />
        <h3>
          {items.length
            ? "Add to your selection"
            : "Drop your " +
              (images ? "images" : "PDF" + (multi ? "s" : "")) +
              " here"}
        </h3>
        <button
          className="btn"
          disabled={!!busy || items.length >= (multi ? 20 : 1)}
          onClick={() => picker.current?.click()}
        >
          {images ? "Choose images" : multi ? "Choose PDFs" : "Choose PDF"}
        </button>
        <small>
          Local processing · {limits.file} MB per file · {limits.batch} MB per
          batch{tool === "pdf-to-jpg" ? " · " + limits.pages + " pages" : ""}
        </small>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!!items.length && (
        <fieldset disabled={!!busy}>
          <legend>Selected files</legend>
          <progress
            aria-label="Batch capacity"
            value={items.reduce((n, f) => n + f.size, 0)}
            max={limits.batch * 1e6}
          />
          <small>
            {size(items.reduce((n, f) => n + f.size, 0))} of {limits.batch} MB
          </small>
          {items.map((f, i) => (
            <div
              className="item"
              key={f.id}
              draggable={multi}
              onDragStart={(e) =>
                e.dataTransfer.setData("text/plain", String(i))
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const from = e.dataTransfer.getData("text/plain");
                if (/^\d+$/.test(from)) move(Number(from), i);
              }}
            >
              <div className="row">
                <b>{f.name}</b>
                <small>
                  {size(f.size)}
                  {!images ? " / " + f.count + " pages" : ""}
                </small>
                {multi && (
                  <>
                    <button
                      aria-label={"Move " + f.name + " up"}
                      disabled={!i}
                      onClick={() => move(i, i - 1)}
                    >
                      ↑
                    </button>
                    <button
                      aria-label={"Move " + f.name + " down"}
                      disabled={i === items.length - 1}
                      onClick={() => move(i, i + 1)}
                    >
                      ↓
                    </button>
                  </>
                )}
                <button
                  aria-label={"Remove " + f.name}
                  onClick={() => {
                    registry.current.delete(f.id);
                    void job.current?.dir?.removeEntry(f.id).catch(() => {});
                    clearResult();
                    set(items.filter((x) => x.id !== f.id));
                  }}
                >
                  Remove
                </button>
              </div>
              {tool === "merge-pdf" && (
                <div className="options">
                  <label>
                    Page order
                    <input
                      placeholder="All pages"
                      value={f.order}
                      onChange={(e) => edit(f.id, "order", e.target.value)}
                    />
                  </label>
                  <label>
                    Rotate selection
                    <select
                      value={f.rotation}
                      onChange={(e) => edit(f.id, "rotation", e.target.value)}
                    >
                      {[0, 90, 180, 270].map((r) => (
                        <option value={r} key={r}>
                          {r}°
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {tool === "merge-pdf" && (
                <PageEditor
                  file={
                    registry.current.get(f.id).renderFile ||
                    registry.current.get(f.id).file
                  }
                  count={f.count}
                  order={f.order}
                  turns={f.turns || {}}
                  onOrder={(s) => edit(f.id, "order", s)}
                  onTurn={(n) =>
                    edit(f.id, "turns", {
                      ...f.turns,
                      [n]: ((f.turns?.[n] || 0) + 90) % 360,
                    })
                  }
                />
              )}
            </div>
          ))}
          <div className="options">
            {tool === "compress-pdf" &&
              select("Compression", "preset", [
                ["lossless", "Lossless"],
                ["balanced", "Balanced"],
                ["extreme", "Extreme"],
              ])}
            {tool === "pdf-to-jpg" &&
              select("Image resolution", "dpi", [
                ["150", "150 DPI"],
                ["300", "300 DPI"],
              ])}
            {images && (
              <>
                {select(
                  "Page size",
                  "paper",
                  simple(["A4", "US Letter", "Fit to image"]),
                )}
                {select(
                  "Orientation",
                  "orientation",
                  simple(["Auto", "Portrait", "Landscape"]),
                )}
                {select("Margins", "margin", [
                  ["0", "None"],
                  ["12", "Small"],
                  ["36", "Large"],
                ])}
              </>
            )}
            {tool === "split-pdf" && (
              <>
                {select(
                  "Split mode",
                  "mode",
                  simple(["Page ranges", "Fixed chunks", "Every page"]),
                )}
                {settings.mode !== "Every page" && (
                  <label>
                    {settings.mode === "Page ranges"
                      ? "Page ranges"
                      : "Pages per file"}
                    <input
                      value={
                        settings.mode === "Page ranges"
                          ? settings.range
                          : settings.chunk
                      }
                      onChange={(e) => {
                        clearResult();
                        opt(
                          settings.mode === "Page ranges" ? "range" : "chunk",
                          e.target.value,
                        );
                      }}
                    />
                  </label>
                )}
              </>
            )}
          </div>
          <button
            className="btn"
            disabled={tool === "merge-pdf" && items.length < 2}
            onClick={run}
          >
            {tools.find((t) => t[0] === tool)![1]}
          </button>
        </fieldset>
      )}
      {busy && (
        <div role="status">
          {busy}… {percent ? percent + "%" : ""}
        </div>
      )}
      {result && (
        <div className="result" role="status">
          <h3>Your file is ready</h3>
          <p>
            {result.name} / {size(result.size)}
            {tool === "compress-pdf"
              ? " / " +
                (result.size === items[0]?.size
                  ? "Original preserved"
                  : Math.round((1 - result.size / items[0]?.size) * 100) +
                    "% smaller")
              : ""}
          </p>
          <a className="btn" href={result.url} download={result.name}>
            Download file
          </a>
          {result.name.endsWith(".pdf") && job.current?.dir && (
            <div className="next">
              Continue with{" "}
              {tools
                .filter((t) => t[0] !== tool && t[0] !== "jpg-to-pdf")
                .map((t) => (
                  <button key={t[0]} onClick={() => next(t[0])}>
                    {t[1]}
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
      {(!!items.length || !!busy || job.current) && (
        <button
          className="clear"
          disabled={busy === "Clearing files" || busy === "Preparing file"}
          onClick={clear}
        >
          {busy ? "Cancel and clear" : "Clear files"}
        </button>
      )}
    </div>
  );
}
