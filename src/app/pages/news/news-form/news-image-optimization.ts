/** Otimização opcional de fotografias JPEG, sem redimensionar a imagem. */
export interface ImageOptimizationResult {
  dataUrl: string;
  originalBytes: number;
  optimizedBytes: number;
  optimized: boolean;
}

const JPEG_PREFIX = 'data:image/jpeg;base64,';
const MAX_PIXELS = 12_000_000;
const JPEG_QUALITY = 0.92;
const MIN_SAVING = 0.10;

export function dataUrlBinaryBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor(base64.length * 3 / 4) - padding);
}

function originalResult(dataUrl: string): ImageOptimizationResult {
  const bytes = dataUrlBinaryBytes(dataUrl);
  return { dataUrl, originalBytes: bytes, optimizedBytes: bytes, optimized: false };
}

/** Mantém o original quando não há ganho relevante, ou quando não é JPEG. */
export function chooseSmallerJpeg(original: string, candidate: string): ImageOptimizationResult {
  const fallback = originalResult(original);
  if (!original.startsWith(JPEG_PREFIX) || !candidate.startsWith(JPEG_PREFIX)) return fallback;
  const bytes = dataUrlBinaryBytes(candidate);
  if (bytes === 0 || bytes > fallback.originalBytes * (1 - MIN_SAVING) ||
      candidate.length >= original.length) return fallback;
  return { dataUrl: candidate, originalBytes: fallback.originalBytes,
    optimizedBytes: bytes, optimized: true };
}

/** Decodifica e recodifica apenas uma fotografia JPEG explicitamente selecionada. */
export async function optimizeJpeg(dataUrl: string): Promise<ImageOptimizationResult> {
  const fallback = originalResult(dataUrl);
  if (!dataUrl.startsWith(JPEG_PREFIX)) return fallback;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const image = new Image();
    image.src = dataUrl;
    await Promise.race([
      image.decode(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Tempo de decodificação excedido.')), 8000);
      })
    ]);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height || width * height > MAX_PIXELS) return fallback;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return fallback;
    context.drawImage(image, 0, 0);
    const candidate = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    // Confirma que o navegador produziu um JPEG decodificável com as mesmas dimensões.
    const result = chooseSmallerJpeg(dataUrl, candidate);
    if (!result.optimized) return fallback;
    const verification = new Image();
    verification.src = result.dataUrl;
    if (timeout !== undefined) clearTimeout(timeout);
    await Promise.race([
      verification.decode(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Tempo de verificação excedido.')), 8000);
      })
    ]);
    return verification.naturalWidth === width && verification.naturalHeight === height
      ? result : fallback;
  } catch {
    return fallback;
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}
