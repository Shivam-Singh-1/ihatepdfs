export const tools = [
  [
    "merge-pdf",
    "Merge PDF",
    "Combine documents into one PDF in the order you choose.",
    "merge",
    "Organize",
    "Select up to 20 PDFs. Move files up or down, select pages in the order you want, and rotate each selection before merging. Page content stays in its original format. Document-level features such as bookmarks, form fields and digital signatures may need rebuilding.",
  ],
  [
    "split-pdf",
    "Split PDF",
    "Extract the pages you need, or divide a PDF into smaller files.",
    "split",
    "Organize",
    "Enter inclusive ranges such as 1-3, 5, 7-9. Each comma-separated entry produces a separate document. You can also split at regular intervals or export every page individually. Multiple outputs download together as a ZIP.",
  ],
  [
    "compress-pdf",
    "Compress PDF",
    "Make a smaller copy while keeping the original safe.",
    "compress",
    "Optimize",
    "Lossless rewrites the PDF structure and removes document metadata. Balanced and Extreme also optimize eligible RGB JPEG images, limiting their long edge to 1,800 or 1,200 pixels at JPEG quality 75 or 55. If the result grows, you receive the original bytes.",
  ],
  [
    "jpg-to-pdf",
    "JPG to PDF",
    "Arrange JPG, PNG or WebP images into a single PDF.",
    "image",
    "Convert",
    "Choose A4, US Letter or fit-to-image. Set orientation and margins, then arrange images in reading order. Standard grayscale and RGB JPEGs with no orientation correction pass through without re-encoding. Other images are oriented and flattened on white.",
  ],
  [
    "pdf-to-jpg",
    "PDF to JPG",
    "Export PDF pages as JPG images for sharing or printing.",
    "photo",
    "Convert",
    "Choose 150 DPI for sharing or 300 DPI for print. Each page becomes a JPEG. A one-page document downloads directly. Longer documents produce a ZIP with numbered images in page order.",
  ],
];
export const guides = [
  [
    "merge-in-reading-order",
    "How to merge PDFs in reading order",
    "merge-pdf",
    "Start with the cover, then add each section in its intended reading order. Move a file up or down in the queue before you run the merge.",
    "For a document with front matter, check the physical page numbers. A printed page labelled “1” may actually be the fourth page in the file. Enter the physical numbers in the page-order field.",
  ],
  [
    "extract-a-page-range",
    "How to extract a page range",
    "split-pdf",
    "Use a hyphen to keep consecutive pages in one document. Enter 3-7 for a five-page extract. Separate groups with commas when they should become different files.",
    "Open the ZIP after download and verify the first and last page of each extract before sending it.",
  ],
  [
    "split-into-chapters",
    "Split a PDF into chapters",
    "split-pdf",
    "Use your table of contents to note where each chapter begins. End each range one page before the next chapter starts.",
    "For equal-length packets, choose Fixed chunks. A final packet can contain fewer pages when the document length is uneven.",
  ],
  [
    "compress-for-upload",
    "Compress a PDF for an upload limit",
    "compress-pdf",
    "Try Lossless first, then Balanced if the portal still rejects the size. Read the actual result size after each attempt. A specific target such as 200 KB depends on the source material.",
    "Inspect small text, seals and signatures at full size. If strict compression makes them hard to read, extract only the pages the portal asks for.",
  ],
  [
    "why-size-stays-the-same",
    "Why a compressed PDF can stay the same size",
    "compress-pdf",
    "A text-heavy PDF can already store its fonts and page descriptions efficiently. A second rewrite can produce a larger file.",
    "The compression tool compares byte counts before offering the download. When the original is smaller, it gives you the original file.",
  ],
  [
    "photos-to-a4",
    "Fit photos onto A4 pages",
    "jpg-to-pdf",
    "Choose A4 and Auto orientation when your set contains both portraits and landscapes. Select a small margin to leave space around the photograph.",
    "Arrange photos before exporting. Open the finished PDF and check that the subject and any handwritten notes are readable at print size.",
  ],
  [
    "scan-receipts",
    "Make a PDF from receipt photos",
    "jpg-to-pdf",
    "Crop away the desk or floor in your photo editor before importing. Keep the date, supplier and total visible in each frame.",
    "Add images in date order. Use Fit to image for long receipts, or A4 for a consistent paper size.",
  ],
  [
    "choose-jpg-resolution",
    "Choose between 150 and 300 DPI",
    "pdf-to-jpg",
    "A 300 DPI rendering has twice the width and height of a 150 DPI rendering. It contains about four times as many pixels and takes more memory to produce.",
    "Use 150 DPI for chat attachments. Choose 300 DPI when fine print needs closer inspection. Raising the DPI cannot restore detail missing from a low-resolution scan.",
  ],
  [
    "export-one-page",
    "Save one PDF page as a JPG",
    "pdf-to-jpg",
    "First extract the page in Split PDF. Choose PDF to JPG from the result to hand the file directly to the next tool.",
    "A single page produces a JPG directly. Multiple pages download as a ZIP so the browser can save them together.",
  ],
  [
    "check-local-processing",
    "Check that your files stay local",
    "merge-pdf",
    "Open the Network panel in browser developer tools and select two PDFs. Run the merge and inspect the requests. The page loads application code and the engine from its own origin.",
    "Once the offline cache has finished, disconnect the network and repeat the merge. Use Clear files when you finish to remove scratch files for the current task.",
  ],
];
export const questions = (t) => [
  [
    "Where do my files go?",
    "The browser processes files on your device. Clear files removes the active job and releases its download link.",
  ],
  [
    "How large can my files be?",
    "Per-file limits are 40, 75 or 150 MB depending on device capacity. The file picker shows your current limit.",
  ],
  ["What will I download?", t[5]],
  [
    "Can I use a password-protected PDF?",
    t[0] === "jpg-to-pdf"
      ? "This tool accepts images. Its PDF output has no password."
      : "Enter the document password when prompted. Newly assembled PDFs are unencrypted. A compression result that preserves the original also preserves its password.",
  ],
];
export const info = {
  privacy: [
    "Privacy",
    "Your documents and passwords stay in this browser. The tools read files locally and create a download on your device. This build has no advertising or analytics scripts. Hosting providers can receive normal page requests, including your IP address.",
  ],
  security: [
    "Security",
    "Files are processed in dedicated Web Workers using WebAssembly. Temporary files use private browser storage when available. Clear files removes the active job. Interrupted jobs are cleaned up on a later visit where browser locking is supported. Downloaded copies remain in your Downloads folder.",
  ],
  about: [
    "About ihatepdfs",
    "ihatepdfs is a browser-based PDF toolkit built with Rust and React. The five tools work without an account. Open any tool to see its file limits and output options before choosing a document.",
  ],
  contact: [
    "Contact",
    "For support, contact the operator who provided this site. Include your browser version, the tool name and the error message. Keep private documents and passwords out of bug reports.",
  ],
};
export const paths = [
  ...tools.map((t) => t[0]),
  "guides",
  ...guides.map((g) => "guides/" + g[0]),
  ...Object.keys(info),
];
