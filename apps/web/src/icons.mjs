const paths = {
  merge: "M4 3h6v5H4z M14 3h6v5h-6z M7 8v4h10V8 M12 12v4 M8 16h8v6H8z",
  split: "M8 2h8v6H8z M12 8v4 M5 16v-4h14v4 M2 16h6v6H2z M16 16h6v6h-6z",
  compress: "M3 3l6 6 M4 9h5V4 M21 21l-6-6 M15 20v-5h5 M14 3h7v7 M3 14v7h7",
  image: "M3 5h18v15H3z M3 17l6-6 5 5 3-3 4 4 M16 9h.1",
  photo: "M5 2h10l4 4v16H5z M15 2v5h4 M7 18l4-5 3 3 2-2 2 3 M14 10h.1",
  lock: "M6 10h12v11H6z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
  file: "M5 2h10l5 5v15H5z M14 2v6h6 M8 13h8 M8 17h6",
  upload: "M12 16V4 M7 9l5-5 5 5 M4 16v5h16v-5",
  book: "M3 4q6-2 9 1 3-3 9-1v15q-6-2-9 1-3-3-9-1z M12 5v15",
  folder: "M2 6h8l2 3h10v12H2z",
};
export const icon = (name, size = 22) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[name] +
  '"/></svg>';
