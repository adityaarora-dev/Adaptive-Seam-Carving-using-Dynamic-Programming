const MAX_UPLOAD_EDGE = 1024;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export function validateImageFile(file: File): string | null {
  if (!file.type.startsWith("image/")) {
    return "Please upload a valid image file (PNG, JPG, WebP).";
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return "Image exceeds the 15 MB limit.";
  }
  return null;
}

/**
 * Downscales oversized camera/4K images in-browser so DP carving stays fast
 * and safely within Render free-tier (512 MB RAM) limits.
 */
export async function prepareImageForCarving(file: File): Promise<File> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      const longest = Math.max(w, h);

      if (longest <= MAX_UPLOAD_EDGE) {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
        return;
      }

      const scale = MAX_UPLOAD_EDGE / longest;
      const targetW = Math.max(2, Math.round(w * scale));
      const targetH = Math.max(2, Math.round(h * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);
      URL.revokeObjectURL(objectUrl);

      const outputType = file.type === "image/png" ? "image/png" : "image/jpeg";
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name, { type: outputType }));
        },
        outputType,
        0.92
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
