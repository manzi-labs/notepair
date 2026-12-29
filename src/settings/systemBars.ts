type SystemBars = { setColors: (top: string, bottom: string, dark: boolean) => void };

function hexColor(name: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d")!;
  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name);
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("");
}

/** Android draws these strips itself. MainActivity.kt provides window.SystemBars. */
export function colorSystemBars(dark: boolean) {
  const bars = (window as { SystemBars?: SystemBars }).SystemBars;
  bars?.setColors(hexColor("--background"), hexColor("--sidebar"), dark);
}
