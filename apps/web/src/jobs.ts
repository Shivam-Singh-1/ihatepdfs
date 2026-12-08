const mb = 1_000_000;
const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const memory = (navigator as Navigator & { deviceMemory?: number })
  .deviceMemory;
const tier =
  mobile || (memory && memory <= 4) ? 0 : memory && memory >= 8 ? 2 : 1;
export const limits = {
  file: [40, 75, 150][tier],
  batch: [60, 120, 250][tier],
  pages: [50, 100, 250][tier],
  pool: [
    1,
    2,
    Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)),
  ][tier],
};
export const size = (n: number) =>
  n < mb ? Math.ceil(n / 1000) + " KB" : (n / mb).toFixed(1) + " MB";
export async function preflight(files: File[], total: number) {
  for (const file of files)
    if (file.size > limits.file * mb)
      throw Error(
        file.name +
          " exceeds the " +
          limits.file +
          " MB per-file limit on this device.",
      );
  if (total > limits.batch * mb)
    throw Error(
      "This selection exceeds the " +
        limits.batch +
        " MB batch limit. Remove a file and try again.",
    );
  const s = await navigator.storage?.estimate?.();
  if (
    s?.quota &&
    s.quota - (s.usage || 0) < 3 * files.reduce((n, f) => n + f.size, 0)
  )
    throw Error("Local storage is low. Free some space or choose fewer files.");
}
export async function root() {
  return (await navigator.storage.getDirectory()).getDirectoryHandle(
    "ihatepdfs",
    { create: true },
  );
}
export async function clean(id: string) {
  if (id)
    await (await root()).removeEntry(id, { recursive: true }).catch(() => {});
}
export async function reaper() {
  if (!navigator.locks || !navigator.storage?.getDirectory) return;
  const dir = await root();
  for await (const name of (dir as any).keys()) {
    const created = Number(name.split("-")[0]);
    if (created && Date.now() - created > 3_600_000)
      await navigator.locks.request(
        name,
        { ifAvailable: true },
        async (lock) => {
          if (lock) await clean(name);
        },
      );
  }
}
export async function stage(
  dir: FileSystemDirectoryHandle | undefined,
  name: string,
  file: Blob,
) {
  if (!dir) return file;
  const handle = await dir.getFileHandle(name, { create: true });
  await file.stream().pipeTo(await handle.createWritable());
  return handle.getFile();
}
export async function newJob() {
  if (!navigator.storage?.getDirectory || !navigator.locks)
    return { id: "", dir: undefined, release: () => {} };
  const id = Date.now() + "-" + crypto.randomUUID();
  let release = () => {},
    acquired = () => {};
  const ready = new Promise<void>((r) => (acquired = r));
  const held = new Promise<void>((r) => (release = r));
  void navigator.locks.request(id, async () => {
    acquired();
    await held;
  });
  await ready;
  try {
    return {
      id,
      dir: await (await root()).getDirectoryHandle(id, { create: true }),
      release,
    };
  } catch (e) {
    release();
    throw e;
  }
}
