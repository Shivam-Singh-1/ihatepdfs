import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) =>
    (f.parentPath + "/" + f.name).replaceAll("\\", "/").replace(/^dist\//, ""),
  )
  .filter((f) => !["sw.js", "_headers", "404.html"].includes(f) && !f.startsWith("examples/"));
const hash = createHash("sha256");
for (const f of files.sort()) hash.update(readFileSync("dist/" + f));
const version = "ihatepdfs-" + hash.digest("hex").slice(0, 12);
const paths = files.map((f) => "/" + f.replace(/(^|\/)index\.html$/, "$1"));
writeFileSync(
  "dist/sw.js",
  `const version=${JSON.stringify(version)},paths=${JSON.stringify(paths)};
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(version);await cache.addAll(paths.filter(p=>!p.includes('pdf_wasm_render')));await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('ihatepdfs-')&&key!==version)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(url.origin!==location.origin||event.request.method!=='GET')return;const path=paths.includes(url.pathname)?url.pathname:url.pathname+'/';if(!paths.includes(path))return;event.respondWith((async()=>{const cache=await caches.open(version);const hit=await cache.match(path);if(hit)return hit;const res=await fetch(event.request);if(res.ok)await cache.put(path,res.clone());return res})())});
self.addEventListener('message',event=>{if(event.data==='prepare-offline')event.waitUntil((async()=>{try{const cache=await caches.open(version);await cache.addAll(paths.filter(p=>p.includes('pdf_wasm_render')));event.ports[0].postMessage(true)}catch{event.ports[0].postMessage(false)}})())});`,
);
