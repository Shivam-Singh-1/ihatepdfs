# ihatepdfs

A browser-only PDF toolkit. The static site includes all five tools, ten guides, privacy and security information, and two compiled Rust WebAssembly engines. Application assets are self-hosted.

## Run the built website

From this directory, run `npm ci` and `npm start`, then open the localhost URL printed in the terminal. Alternatively serve the supplied `dist` directory with any static HTTP server. Use HTTPS for a remote host. Browsers restrict workers and private storage when pages are opened directly as files.

## Rebuild and deploy

Run `npm run build`. For a production build, set `SITE_ORIGIN` to your actual HTTPS origin first. The static generator writes canonical URLs and a sitemap when an origin is configured. Deploy the contents of `dist` to Cloudflare Pages, using `npm run build` as the build command and `dist` as the output folder. Assets include a service worker. The rasterizer is cached when first used or when offline tools are prepared.

The checked-in WASM modules are ready to use. To change them, install the Rust wasm32-unknown-unknown target and wasm-bindgen-cli matching Cargo.lock, then run `scripts/wasm.ps1` in PowerShell. It also uses wasm-opt when available. Run `cargo test -p pdf-core` for native tests and `npm test` with the local site running for browser workflow checks. The browser tests use installed Microsoft Edge by default.

## Operating details

Merge and split preserve page content and inherited page properties. They rebuild the document catalog. Review interactive forms, bookmarks, links and signatures after restructuring a PDF. Compression targets eligible JPEG streams conservatively. Pixel limits for image optimization are documented on the tool page. It cannot guarantee a target byte size.

Temporary inputs and results are staged in origin-private storage where supported. Browser memory is the fallback. Clear files removes the current job. Old unlocked jobs become eligible for cleanup after an hour. PDF rendering uses up to four workers with device-specific limits. Handoffs require private storage.

The site ships without advertising scripts. Before public launch, configure the actual contact channel, domain, hosting account, Search Console and publisher settings. Only add an ads.txt entry issued by the publisher account.


## Google Search launch

Set SITE_ORIGIN to the HTTPS origin visitors will actually use, then run `npm run build:public`. This command builds the site and checks the HTML, canonical URLs, sitemap, internal links and missing-page template before deployment. The ordinary local build omits domain-specific metadata until an origin is supplied.

Serve the contents of dist from the root of the public host. Configure a 404 status for unknown paths and redirect alternate domains to the preferred HTTPS origin. Verify the domain in Google Search Console and submit /sitemap.xml. Use URL Inspection on a tool page and a guide to check crawl access and Google's selected canonical. Once impressions appear, review queries and landing pages in the Performance report.
