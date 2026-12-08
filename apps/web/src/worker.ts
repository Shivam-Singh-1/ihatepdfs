import { zipSync } from "fflate";
const modules = new Map();
async function engine(kind: string) {
  if (!modules.has(kind))
    modules.set(
      kind,
      (async () => {
        const path = "/wasm/pdf_wasm_" + kind + ".js";
        const m = await import(/* @vite-ignore */ path);
        await m.default();
        return m;
      })(),
    );
  return modules.get(kind);
}
function sequence(spec: string, count: number): number[][] {
  if (!spec.trim()) throw Error("Enter at least one page number or range.");
  return spec.split(",").map((entry) => {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(entry);
    if (!match) throw Error("Use page ranges such as 1-3, 5.");
    const a = Number(match[1]),
      b = Number(match[2] || a);
    if (a < 1 || b < a || b > count)
      throw Error("Page ranges must be between 1 and " + count + ".");
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  });
}
function jpegInfo(bytes: Uint8Array) {
  if (bytes[0] !== 255 || bytes[1] !== 216) return;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let info;
  for (let i = 2; i + 9 < bytes.length;) {
    if (bytes[i] !== 255) break;
    const marker = bytes[i + 1],
      len = v.getUint16(i + 2);
    if (len < 2 || i + 2 + len > bytes.length) break;
    if (marker === 225) return; // EXIF may specify a rotation or reflection.
    if (marker === 192 || marker === 194) {
      const c = bytes[i + 9];
      if ((c === 1 || c === 3) && bytes[i + 4] === 8)
        info = { w: v.getUint16(i + 7), h: v.getUint16(i + 5), c };
    }
    if (marker === 218) break;
    i += 2 + len;
  }
  return info;
}
async function photo(builder: any, file: Blob, settings: any) {
  let bytes = new Uint8Array(await file.arrayBuffer()),
    info = jpegInfo(bytes);
  if (!info) {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    try {
      if (bitmap.width * bitmap.height > 32e6)
        throw Error("Image exceeds the 32 megapixel decoding limit.");
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height),
        ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0);
      bytes = new Uint8Array(
        await (
          await canvas.convertToBlob({ type: "image/jpeg", quality: 0.94 })
        ).arrayBuffer(),
      );
      info = { w: canvas.width, h: canvas.height, c: 3 };
    } finally {
      bitmap.close();
    }
  }
  const { w, h, c } = info,
    m = Number(settings.margin);
  let [pw, ph] =
    settings.paper === "Fit to image"
      ? [w * 0.75 + 2 * m, h * 0.75 + 2 * m]
      : settings.paper === "US Letter"
        ? [612, 792]
        : [595.28, 841.89];
  const landscape =
    settings.orientation === "Landscape" ||
    (settings.orientation === "Auto" && w > h);
  if (landscape !== pw > ph) [pw, ph] = [ph, pw];
  builder.image(bytes, w, h, c, pw, ph, m);
}
const asBlob = (data: any, type: string) => new Blob([data], { type });
const report = (done: number, total: number) =>
  self.postMessage({ progress: Math.round((done / total) * 100) });
async function run(m: any) {
  if (m.action === "render") {
    const mod = await engine("render"),
      renderer = new mod.Renderer(new Uint8Array(await m.file.arrayBuffer()));
    try {
      for (const i of m.indices) {
        const data = renderer.page(i, m.dpi);
        self.postMessage({ page: i, data }, [data.buffer]);
      }
    } finally {
      renderer.free();
    }
    return {};
  }
  const mod = await engine("core");
  if (m.action === "inspect") {
    const data = new Uint8Array(await m.file.arrayBuffer());
    return {
      count: mod.inspect(data, m.password),
      unlocked: m.password
        ? asBlob(mod.unlock(data, m.password), "application/pdf")
        : undefined,
    };
  }
  const { tool, items, settings } = m;
  const bytes = async (i: number) =>
    new Uint8Array(await items[i].file.arrayBuffer());
  let data;
  if (tool === "compress-pdf")
    data = mod.compress(await bytes(0), items[0].password, settings.preset);
  else if (tool === "split-pdf") {
    const first = items[0],
      n = first.count,
      input = await bytes(0);
    const chunk = settings.mode === "Every page" ? 1 : Number(settings.chunk);
    if (
      settings.mode === "Fixed chunks" &&
      (!Number.isSafeInteger(chunk) || chunk < 1)
    )
      throw Error("Choose a positive whole number for pages per file.");
    const groups =
      settings.mode === "Page ranges"
        ? sequence(settings.range, n)
        : Array.from({ length: Math.ceil(n / chunk) }, (_, k) =>
            Array.from(
              { length: Math.min(chunk, n - k * chunk) },
              (_, i) => k * chunk + i + 1,
            ),
          );
    const pieces: Record<string, Uint8Array> = {};
    let total = 0;
    for (const [i, group] of groups.entries()) {
      const b = new mod.Builder();
      try {
        b.append(
          input,
          first.password,
          Uint32Array.from(group),
          0,
          new Int32Array(),
        );
      } catch (e) {
        b.free();
        throw e;
      }
      const output = b.finish();
      total += output.length;
      if (total > m.outputLimit)
        throw Error(
          "Output exceeds the device batch limit. Select fewer ranges.",
        );
      if (groups.length === 1) {
        data = output;
        break;
      }
      pieces["part-" + String(i + 1).padStart(3, "0") + ".pdf"] = output;
      report(i + 1, groups.length);
    }
    if (!data)
      return {
        file: asBlob(zipSync(pieces, { level: 0 }), "application/zip"),
        name: "split-pages.zip",
      };
  } else {
    const builder = new mod.Builder();
    try {
      for (const [i, item] of items.entries()) {
        if (tool === "jpg-to-pdf") await photo(builder, item.file, settings);
        else
          builder.append(
            await bytes(i),
            item.password,
            Uint32Array.from(
              item.order ? sequence(item.order, item.count).flat() : [],
            ),
            Number(item.rotation),
            Int32Array.from(
              { length: item.count },
              (_, i) => item.turns?.[i + 1] || 0,
            ),
          );
        report(i + 1, items.length);
      }
    } catch (e) {
      builder.free();
      throw e;
    }
    data = builder.finish();
  }
  return {
    file: asBlob(data, "application/pdf"),
    name:
      (
        {
          "jpg-to-pdf": "photos",
          "compress-pdf": "compressed",
          "split-pdf": "extract",
          "merge-pdf": "merged",
        } as any
      )[tool] + ".pdf",
  };
}
self.onmessage = async (e) => {
  try {
    self.postMessage({ result: await run(e.data) });
  } catch (err) {
    self.postMessage({
      error: String(err instanceof Error ? err.message : err),
    });
  }
};
