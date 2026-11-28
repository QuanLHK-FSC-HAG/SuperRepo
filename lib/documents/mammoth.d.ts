/**
 * Khai báo kiểu tay cho gói `mammoth` (1.13.0).
 *
 * Gói mammoth không kèm file `.d.ts` và `@types/mammoth` chưa được cài
 * (quy tắc Giai đoạn 3: KHÔNG chạy npm install, KHÔNG sửa package.json),
 * nên khai báo tối thiểu phần API mà SuperRepo dùng ở đây
 * (`extractRawText` phía trình duyệt). Nếu sau này cài `@types/mammoth`
 * thì xóa file này để dùng type chính thức của gói.
 */
declare module "mammoth" {
  export interface MammothMessage {
    type: string;
    message: string;
  }

  export interface MammothResult {
    value: string;
    messages: MammothMessage[];
  }

  export interface MammothExtractInput {
    arrayBuffer?: ArrayBuffer;
    buffer?: Buffer;
    path?: string;
  }

  export function extractRawText(
    input: MammothExtractInput,
  ): Promise<MammothResult>;

  export function convertToHtml(
    input: MammothExtractInput,
  ): Promise<MammothResult>;
}
