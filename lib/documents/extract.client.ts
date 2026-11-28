/**
 * lib/documents/extract.client.ts — Trích xuất text từ file PHÍA TRÌNH DUYỆT.
 *
 * File này chạy hoàn toàn ở client ("use client"): file không bao giờ được
 * gửi lên server để trích xuất — server chỉ nhận `text` đã trích xong
 * (xem POST /api/documents). Trích xuất phía trình duyệt giúp:
 * - Không tốn quota/băng thông server cho file nặng;
 * - PDF/DOCX/XLSX được xử lý bằng thư viện JS chạy ngay trong trình duyệt.
 *
 * Thư viện (đã cài sẵn, KHÔNG cài thêm):
 * - PDF: `pdfjs-dist` 6.x — `getDocument({ data })` + `GlobalWorkerOptions`.
 *   Worker được nạp bằng `new URL("pdfjs-dist/build/pdf.worker.min.mjs",
 *   import.meta.url)` để bundler đóng gói kèm worker; nếu cách này thất
 *   bại (môi trường build lạ) thì fallback sang worker trên CDN jsDelivr
 *   cùng đúng phiên bản pdfjs đang cài.
 * - DOCX: `mammoth.extractRawText({ arrayBuffer })`.
 * - XLSX: `xlsx` — đọc từng sheet thành text (mỗi dòng: các ô nối bằng " | ").
 *
 * Giới hạn: file tối đa 20 MB. File không hỗ trợ hoặc không trích được chữ
 * nào (vd: PDF scan toàn ảnh) thì throw lỗi tiếng Việt rõ ràng.
 */

"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";

export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_FILE_SIZE_LABEL = "20 MB";

export const SUPPORTED_EXTENSIONS = ["pdf", "docx", "xlsx"] as const;
export type SupportedExtension = (typeof SUPPORTED_EXTENSIONS)[number];

export interface ExtractResult {
  text: string;
  /** Số trang (chỉ có với PDF). */
  pages?: number;
}

function getExtension(fileName: string): string {
  const parts = fileName.split(".");
  return parts.length > 1 ? (parts.pop() ?? "").toLowerCase() : "";
}

/** Worker pdfjs chỉ cần nạp một lần trong vòng đời trang. */
let pdfWorkerReady = false;

async function extractPdf(file: File): Promise<ExtractResult> {
  const pdfjsLib = await import("pdfjs-dist");
  if (!pdfWorkerReady) {
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
    } catch {
      // Fallback: worker trên CDN, đúng phiên bản pdfjs đang cài.
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
    }
    pdfWorkerReady = true;
  }

  const data = new Uint8Array(await file.arrayBuffer());
  let pdf: PDFDocumentProxy;
  try {
    const loadingTask = pdfjsLib.getDocument({ data });
    pdf = await loadingTask.promise;
  } catch {
    throw new Error(
      "Không đọc được file PDF này (file có thể bị hỏng hoặc được mã hóa).",
    );
  }

  const pages = pdf.numPages;
  const pageTexts: string[] = [];
  for (let pageNum = 1; pageNum <= pages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const text = content.items
      .map((item: unknown) => {
        // Item có thể là TextItem (có `str`) hoặc TextMarkedContent (không có).
        if (typeof item !== "object" || item === null || !("str" in item)) {
          return "";
        }
        const record = item as { str?: unknown; hasEOL?: unknown };
        const str = typeof record.str === "string" ? record.str : "";
        // `hasEOL` = hết dòng trong PDF -> xuống dòng, còn không thì cách 1 khoảng trắng.
        return record.hasEOL === true ? `${str}\n` : `${str} `;
      })
      .join("")
      .replace(/[ \t]+/g, " ")
      .trim();
    pageTexts.push(text);
  }
  return { text: pageTexts.filter(Boolean).join("\n\n"), pages };
}

async function extractDocx(file: File): Promise<ExtractResult> {
  // `mammoth` chưa có type đi kèm trong gói (không chạy npm install),
  // kiểu khai báo tay ở `lib/documents/mammoth.d.ts`.
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({
    arrayBuffer: await file.arrayBuffer(),
  });
  return { text: result.value };
}

async function extractXlsx(file: File): Promise<ExtractResult> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const parts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
      blankrows: false,
    });
    const lines = rows
      .map((row) =>
        (row as unknown[])
          .map((cell) => String(cell ?? "").trim())
          .filter((cell) => cell.length > 0)
          .join(" | "),
      )
      .filter((line) => line.length > 0);
    if (lines.length > 0) {
      parts.push(`[Sheet: ${sheetName}]\n${lines.join("\n")}`);
    }
  }
  return { text: parts.join("\n\n") };
}

/**
 * Trích text từ một file PDF/DOCX/XLSX, hoàn toàn phía trình duyệt.
 *
 * @throws Error tiếng Việt khi: sai định dạng, file quá 20 MB, file rỗng,
 *   hoặc không trích được chữ nào (vd: PDF scan toàn ảnh — cần OCR,
 *   SuperRepo chưa hỗ trợ).
 */
export async function extractText(file: File): Promise<ExtractResult> {
  const ext = getExtension(file.name);
  if (
    !(SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)
  ) {
    throw new Error(
      `Định dạng .${ext || "(không rõ)"} chưa được hỗ trợ. Chỉ hỗ trợ PDF, DOCX và XLSX.`,
    );
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `File "${file.name}" nặng ${(file.size / 1024 / 1024).toFixed(1)} MB, vượt giới hạn ${MAX_FILE_SIZE_LABEL}. Hãy chia nhỏ file rồi thử lại.`,
    );
  }
  if (file.size === 0) {
    throw new Error(`File "${file.name}" rỗng, không có nội dung để trích xuất.`);
  }

  let result: ExtractResult;
  switch (ext as SupportedExtension) {
    case "pdf":
      result = await extractPdf(file);
      break;
    case "docx":
      result = await extractDocx(file);
      break;
    case "xlsx":
      result = await extractXlsx(file);
      break;
    default:
      throw new Error(`Định dạng .${ext} chưa được hỗ trợ.`);
  }

  const text = result.text.trim();
  if (!text) {
    throw new Error(
      `Không trích được chữ nào từ "${file.name}". File có thể là bản scan toàn ảnh (cần OCR) hoặc không chứa văn bản.`,
    );
  }
  return { text, pages: result.pages };
}
