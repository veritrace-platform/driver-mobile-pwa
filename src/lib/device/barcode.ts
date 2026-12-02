export type BarcodeFormat = "code_128" | "data_matrix" | "qr_code";

export interface DetectedBarcode {
  rawValue: string;
  format: string;
}

export interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

let cachedConstructor: BarcodeDetectorConstructor | null = null;

/**
 * Loads native BarcodeDetector if available and formats are supported,
 * otherwise lazily loads the ZXing WASM ponyfill per ADR-0022.
 */
export async function getBarcodeDetector(): Promise<BarcodeDetectorLike> {
  if (!cachedConstructor) {
    const globalObj = globalThis as typeof globalThis & {
      BarcodeDetector?: BarcodeDetectorConstructor;
    };

    if (typeof globalObj.BarcodeDetector === "function") {
      try {
        const supported =
          (await globalObj.BarcodeDetector.getSupportedFormats?.()) ?? [];
        if (supported.includes("code_128") && supported.includes("qr_code")) {
          cachedConstructor = globalObj.BarcodeDetector;
        }
      } catch {
        // Fall through to polyfill
      }
    }

    if (!cachedConstructor) {
      const mod = await import("barcode-detector/ponyfill");
      cachedConstructor =
        mod.BarcodeDetector as unknown as BarcodeDetectorConstructor;
    }
  }

  return new cachedConstructor({
    formats: ["code_128", "data_matrix", "qr_code"],
  });
}
