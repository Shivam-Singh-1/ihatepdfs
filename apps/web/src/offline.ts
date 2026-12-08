const button = document.querySelector<HTMLButtonElement>("#prepare");
if (button && "serviceWorker" in navigator) {
  button.hidden = false;
  button.onclick = async () => {
    button.disabled = true;
    button.textContent = "Preparing offline toolsâ€¦";
    try {
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready,
        channel = new MessageChannel();
      const result = new Promise((resolve) => {
        channel.port1.onmessage = (e) => resolve(e.data);
      });
      registration.active!.postMessage("prepare-offline", [channel.port2]);
      if (!(await result)) throw Error();
      button.textContent = "Tools ready offline";
    } catch {
      button.disabled = false;
      button.textContent = "Retry offline setup";
    }
  };
}
