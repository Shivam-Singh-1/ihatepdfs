import {spawnSync} from "node:child_process";
const origin=process.env.SITE_ORIGIN;
if (!origin || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(origin))
  throw Error("Set SITE_ORIGIN to the public HTTPS origin for this site.");
const env={...process.env,REQUIRE_SITE_ORIGIN:"1"};
for(const args of [["node_modules/vite/bin/vite.js","build"],["apps/web/src/ssg.mjs"],["scripts/offline.mjs"],["tests/seo.mjs"]]){
  const r=spawnSync(process.execPath,args,{env,stdio:"inherit"});
  if(r.status!==0)process.exit(r.status??1);
}
