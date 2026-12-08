import {search,examples,comparison} from "./search-content.mjs";
import { tools, guides, questions, info, paths } from "./data.mjs";
import { icon } from "./icons.mjs";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
const dest = process.argv[2] || "dist",
  origin = process.env.SITE_ORIGIN?.replace(/\/$/, "");
if (origin && !/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin))
  throw Error("Set SITE_ORIGIN to a bare HTTP(S) origin.");
if (process.env.REQUIRE_SITE_ORIGIN === "1" && !origin?.startsWith("https://"))
  throw Error("Set SITE_ORIGIN to the public HTTPS domain before building for Google.");
const template = readFileSync(dest + "/index.html", "utf8");
const nav =
  '<header><div class="bar"><a class="brand" href="/"><i>' +
  icon("file", 27) +
  '</i>ihatepdfs</a><nav><a href="/#toolkit">All tools</a><a href="/guides/">Guides</a><a href="/privacy/">Privacy</a></nav></div></header>';
const link = (t) => '<a href="/' + t[0] + '/">' + t[1] + "</a>";
const footer =
  '<footer><div class="foot"><a class="brand" href="/">ihatepdfs</a><div>' +
  tools.map(link).join("") +
  "</div><div>" +
  Object.entries(info)
    .map(([k, v]) => link([k, v[0]]))
    .join("") +
  '</div><div><button hidden id="prepare">Prepare tools for offline use</button></div></div></footer>';
const cards = (list) =>
  list
    .map(
      (t) =>
        '<a class="card ' +
        t[0] +
        '" href="/' +
        t[0] +
        '/" data-category="' +
        t[4] +
        '"><i>' +
        icon(t[3], 29) +
        "</i><h3>" +
        t[1] +
        "</h3><p>" +
        t[2] +
        "</p></a>",
    )
    .join("");
const home =
  '<section class="hero"><div><h1>Free online<br>PDF tools.</h1><p>Merge, split, compress and convert files on your device.</p><a class="btn" href="#toolkit">Explore tools</a></div><div class="art" aria-hidden="true"><div class="paper back"></div><div class="paper mid"></div><div class="paper front"><b>PDF</b><span></span><span></span><span></span></div><div class="clip"></div></div></section><section id="toolkit"><div class="sectionhead"><h2>Your PDF toolkit</h2><div id="filters"></div></div><div class="grid">' +
  cards(tools) +
  "</div></section>";
const related = (t) =>
  '<h2>Related guides</h2><div class="articles">' +
  guides
    .filter((g) => g[2] === t[0])
    .map((g) => link(["guides/" + g[0], g[1]]))
    .join("") +
  "</div>";
const guideList =
  '<h1>PDF guides</h1><p>Practical instructions for working with documents on your device.</p><div class="articles">' +
  guides.map((g) => link(["guides/" + g[0], g[1]])).join("") +
  "</div>";
for (const path of ["", ...paths]) {
  const t = tools.find((x) => x[0] === path),
    g = guides.find((x) => "guides/" + x[0] === path);
  let title = t
    ? search[path][0]
    : g?.[1] ||
      info[path]?.[0] ||
      (path ? "PDF guides" : "Free local PDF tools");
  let desc =
    search[path]?.[1] ||
    g?.[3] ||
    info[path]?.[1] ||
    (path === "guides" ? "Learn how to extract PDF pages, fit photos to A4, choose a JPG resolution and reduce a scanned PDF for an upload limit." : "") ||
    "Merge, split, compress and convert PDFs in your browser. Files stay on your device.";
  let body = home,
    graph = [];
  const url = (origin || "") + "/" + (path ? path + "/" : "");
  if (t) {
    const faq = questions(t);
    body =
      '<a class="crumb" href="/#toolkit">All tools</a><div class="tooltitle ' +
      t[0] +
      '"><i>' +
      icon(t[3], 30) +
      "</i><h1>" +
      t[1] +
      '</h1></div><h2 class="sub">' +
      t[2] +
      '</h2><div id="workspace" data-tool="' +
      path +
      '"><div class="drop"><strong>Choose files to begin</strong><p>Local processing. Device limits load when JavaScript starts.</p></div></div><section class="article"><h2>Using ' +
      t[1] +
      "</h2><p>" +
      t[5] +
      "</p><ol>"+search[path].slice(2).map(step=>"<li>"+step+"</li>").join("")+"</ol>" +
      (path==="compress-pdf"?'<p><a href="/guides/compress-for-upload/">Compare measured sizes for all three compression presets</a>.</p>':"") +
      "<h2>Common questions</h2>" +
      faq
        .map(
          ([q, a]) =>
            "<details><summary>" + q + "</summary><p>" + a + "</p></details>",
        )
        .join("") +
      related(t) +
      "</section>";
    graph = [
      {
        "@type": "WebApplication",
        name: t[1],
        url,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: ["Home", t[1]].map((name, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name,
          item: i ? url : (origin || "") + "/",
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: faq.map(([name, text]) => ({
          "@type": "Question",
          name,
          acceptedAnswer: { "@type": "Answer", text },
        })),
      },
    ];
  } else if (path) {
    body =
      '<article class="article standalone"><a class="crumb" href="/">Home</a>' +
      (g
        ? "<h1>" +
          g[1] +
          "</h1><p>" +
          g[3] +
          "</p><p>" +
          g[4] +
          "</p><h2>" + examples[g[0]][0] + "</h2><p>" + examples[g[0]][1] + "</p><p>" + examples[g[0]][2] + "</p>" +
          (g[0] === "compress-for-upload" ? comparison() : "") +
          "<h2>Use the tool</h2>" +
          link(tools.find((t) => t[0] === g[2]))
        : info[path]
          ? "<h1>" + title + "</h1><p>" + desc + "</p>"
          : guideList) +
      "</article>";
  }
  if(g){
    body=body.replace('href="/">Home</a>', 'href="/">Home</a> / <a class="crumb" href="/guides/">PDF guides</a>');
    graph.push({"@type":"Article",headline:g[1],description:desc,inLanguage:"en",mainEntityOfPage:url});
  }
  if(path && !t){
    const trail=[["Home","/"],...(g?[["PDF guides","/guides/"]]:[]),[title,path+"/"]];
    graph.push({"@type":"BreadcrumbList",itemListElement:trail.map(([name,href],i)=>({"@type":"ListItem",position:i+1,name,item:i===trail.length-1?url:(origin||"")+href}))});
  }
  if(!path) graph.push({"@type":"WebSite",name:"ihatepdfs",url:(origin||"")+"/",inLanguage:"en"});
  title += " | ihatepdfs";
  const esc = (s) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  const meta =
    (path === ""
      ? '<meta name="google-site-verification" content="iOe74h5_r1Qn7CHaU7dlLrO-yaIml3PY7NiKgZ0AzUE" />'
      : "") +
    "<title>" +
    title +
    '</title><meta name="description" content="' +
    esc(desc) +
    '"><meta property="og:title" content="' +
    esc(title) +
    '"><meta property="og:description" content="' +
    esc(desc) +
    '"><meta name="twitter:card" content="summary">' +
    (origin
      ? '<link rel="canonical" href="' +
        url +
        '"><meta property="og:url" content="' +
        url +
        '">'
      : "") +
    (graph.length
      ? '<script type="application/ld+json">' +
        JSON.stringify({ "@context": "https://schema.org", "@graph": graph }) +
        "</script>"
      : "");
  mkdirSync(dest + "/" + path, { recursive: true });
  writeFileSync(
    dest + "/" + path + "/index.html",
    template
      .replace("<!--meta-->", meta)
      .replace("<!--app-->", nav + "<main>" + body + "</main>" + footer),
  );
}
writeFileSync(
  dest + "/robots.txt",
  "User-agent: *\nAllow: /\nDisallow: /jobs/\n" +
    (origin ? "Sitemap: " + origin + "/sitemap.xml\n" : ""),
);
if (origin)
  writeFileSync(
    dest + "/sitemap.xml",
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      ["", ...paths]
        .map(
          (p) =>
            "<url><loc>" + origin + "/" + (p ? p + "/" : "") + "</loc></url>",
        )
        .join("") +
      "</urlset>",
  );

writeFileSync(dest+"/404.html", template.replace("<!--meta-->",'<title>Page not found | ihatepdfs</title><meta name="robots" content="noindex">').replace("<!--app-->",nav+'<main><h1>Page not found</h1><p><a href="/">Browse all PDF tools</a> or <a href="/guides/">find a PDF guide</a>.</p></main>'+footer));
