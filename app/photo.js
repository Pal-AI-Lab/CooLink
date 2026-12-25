/**
 * A picture the person picks, made ready to send: at most SIDE long, as a JPEG. That is all Coo's model looks at, it goes
 * over the network in a moment, and where the picture was taken is not in it any more.
 */
const SIDE = 2048, QUALITY = .88;

/** Throws where the web view cannot read the format (HEIC on many phones). */
export async function readPhoto(file) {
  const from = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = from;
    await img.decode();
    const k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight)), canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k)); canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); // a JPEG has nothing to see through
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', QUALITY));
    if (!blob) throw new Error('not drawn');
    return { file: new File([blob], `${file.name.replace(/\.[^.]*$/, '')}.jpg`, { type: 'image/jpeg' }), url: URL.createObjectURL(blob) };
  } finally { URL.revokeObjectURL(from); }
}
