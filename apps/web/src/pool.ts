import { limits, stage } from "./jobs";
import { Zip, ZipPassThrough } from "fflate";
export class Workers {
  private workers = new Map<Worker, (err: Error) => void>();
  cancel() {
    for (const [worker, reject] of this.workers) {
      worker.terminate();
      reject(Error("Cancelled."));
    }
    this.workers.clear();
  }
  call(payload: any, update: (m: any) => void = () => {}): Promise<any> {
    return new Promise((resolve, reject) => {
      const w = new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      });
      this.workers.set(w, reject);
      const end = () => {
        this.workers.delete(w);
        w.terminate();
      };
      w.onerror = (e) => {
        end();
        reject(Error(e.message || "Worker stopped. Try a smaller file."));
      };
      w.onmessage = ({ data: m }) => {
        if (m.error) {
          end();
          reject(Error(m.error));
        } else if (m.result) {
          end();
          resolve(m.result);
        } else {
          try {
            update(m);
          } catch (e) {
            end();
            reject(e);
          }
        }
      };
      w.postMessage(payload);
    });
  }
  async render(
    item: any,
    dpi: number,
    dir: FileSystemDirectoryHandle | undefined,
    progress: (p: number) => void,
  ) {
    if (item.count > limits.pages)
      throw Error(
        "This device supports up to " +
          limits.pages +
          " pages per export. Split the PDF first.",
      );
    const n = Math.min(limits.pool, item.count),
      chunks: BlobPart[] = [];
    const name = item.count === 1 ? "page-001.jpg" : "pdf-pages.zip";
    const handle = dir
      ? await dir.getFileHandle("export-" + name, { create: true })
      : null;
    const sink = handle ? await handle.createWritable() : null;
    let pending = Promise.resolve(),
      count = 0,
      total = 0;
    function write(data: Uint8Array) {
      total += data.length;
      if (total > limits.batch * 1e6)
        throw Error(
          "Export exceeds the device batch limit. Select 150 DPI or split the PDF.",
        );
      if (sink) {
        pending = pending.then(() => sink.write(data as any));
        pending.catch(() => {});
      } else chunks.push(data as BlobPart);
    }
    const zip =
      item.count > 1
        ? new Zip((err, data) => {
            if (err) throw err;
            write(data);
          })
        : null;
    try {
      await Promise.all(
        Array.from({ length: n }, (_, k) =>
          this.call(
            {
              action: "render",
              file: item.renderFile || item.file,
              dpi,
              indices: Array.from(
                { length: Math.ceil((item.count - k) / n) },
                (_, j) => k + j * n,
              ),
            },
            (m) => {
              if (!m.data) return;
              if (zip) {
                const entry = new ZipPassThrough(
                  "page-" + String(m.page + 1).padStart(3, "0") + ".jpg",
                );
                zip.add(entry);
                entry.push(m.data, true);
              } else write(m.data);
              progress(Math.round((++count / item.count) * 100));
            },
          ),
        ),
      );
      zip?.end();
      await pending;
      await sink?.close();
      return {
        name,
        file: handle
          ? await handle.getFile()
          : new Blob(chunks, { type: zip ? "application/zip" : "image/jpeg" }),
      };
    } catch (e) {
      this.cancel();
      await pending.catch(() => {});
      await sink?.abort().catch(() => {});
      throw e;
    }
  }
}
