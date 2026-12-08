import assert from "node:assert/strict";
import {existsSync,readFileSync,statSync} from "node:fs";
import {resolve,join} from "node:path";
import {paths} from "../apps/web/src/data.mjs";
const dist=resolve(process.argv[2]||"dist");
const origin=process.env.SITE_ORIGIN?.replace(/\/$/,"");
const titles=new Set(), descriptions=new Set(), routes=new Set(["/",...paths.map(p=>"/"+p+"/")]);
const links=new Map();
const read=name=>readFileSync(join(dist,name),"utf8");
for(const route of routes){
  const html=read(route+"index.html");
  const get=regex=>{const value=html.match(regex)?.[1];assert.ok(value,route+" missing "+regex);return value};
  assert.equal((html.match(/<h1\b/g)||[]).length,1,route);
  assert.doesNotMatch(html,/name="robots" content="noindex/);
  const title=get(/<title>([^<]+)<\/title>/),desc=get(/<meta name="description" content="([^"]+)"/);
  assert.ok(!titles.has(title)&&!descriptions.has(desc),"Duplicate metadata at "+route);
  titles.add(title);descriptions.add(desc);
  const graph=JSON.parse(get(/<script type="application\/ld\+json">(.+?)<\/script>/s))["@graph"];
  assert.ok(graph.length,route);
  if(origin)assert.equal(get(/<link rel="canonical" href="([^"]+)"/),origin+route);
  const targets=[];
  for(const [,href] of html.matchAll(/\bhref="(\/[^"]*)"/g)){
    const target=href.split("#")[0];
    if(routes.has(target)) targets.push(target);
    else assert.ok(existsSync(join(dist,target))&&statSync(join(dist,target)).isFile(),route+" broken link "+href);
  }
  links.set(route,targets);
}
const reached=new Set(["/"]);for(const page of reached)for(const next of links.get(page))reached.add(next);
assert.equal(reached.size,routes.size,"Orphaned routes");
if(origin){
  assert.deepEqual(new Set([...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1])),new Set([...routes].map(p=>origin+p)));
  assert.ok(read("robots.txt").includes("Sitemap: "+origin+"/sitemap.xml"));
}
assert.match(read("404.html"),/name="robots" content="noindex"/);
console.log("SEO checks passed for "+routes.size+" reachable routes"+(origin?", including production canonicals and sitemap.":"."));
