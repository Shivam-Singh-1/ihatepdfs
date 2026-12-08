import "./style.css";
import "./offline";
const filters = document.querySelector("#filters");
if (filters) {
  for (const label of ["All", "Organize", "Optimize", "Convert"]) {
    const button = document.createElement("button");
    button.textContent = label;
    button.setAttribute("aria-pressed", String(label === "All"));
    button.onclick = () => {
      for (const child of filters.children) child.setAttribute("aria-pressed", String(child === button));
      document.querySelectorAll<HTMLElement>(".card").forEach(card => {
        card.hidden = label !== "All" && card.dataset.category !== label;
      });
    };
    filters.append(button);
  }
}
if (document.querySelector("#workspace")) {
  void import("./main");
  if ("serviceWorker" in navigator) window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
