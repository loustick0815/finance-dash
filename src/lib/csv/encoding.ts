import chardet from "chardet";
import iconv from "iconv-lite";

/**
 * Erkennt die Kodierung eines CSV-Buffers (deutsche Bank-Exporte sind oft
 * Windows-1252/ISO-8859-1 statt UTF-8) und dekodiert ihn zu einem String.
 */
export function decodeCsvBuffer(buffer: Buffer): string {
  const detected = chardet.detect(buffer);
  const encoding = detected && iconv.encodingExists(detected) ? detected : "utf-8";
  return iconv.decode(buffer, encoding);
}
