// Shrinks a picked picture in the browser so uploads stay small and fast.
export async function prepareImage(file, { maxSide = 1600, quality = 0.84 } = {}) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file (JPG, PNG or WebP).");
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error("That image is too large. Please choose one under 25 MB.");
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read that image. Try a JPG, PNG or WebP file."));
      el.src = url;
    });

    const scale = Math.min(1, maxSide / img.naturalWidth, maxSide / img.naturalHeight);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000"; // JPEG has no transparency
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const toBlob = (q) => new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", q));
    let blob = await toBlob(quality);
    if (blob && blob.size > 2.8 * 1024 * 1024) blob = await toBlob(0.6); // keep it under the 3 MB server limit
    if (!blob) throw new Error("Could not process that image.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}