/**
 * lib/drive/picker.ts — Helper phía client cho Google Picker API.
 *
 * Picker cho người dùng chọn file từ chính Google Drive của họ mà không
 * cần app liệt kê toàn bộ Drive. Dùng 2 thư viện của Google tải động:
 *  - `gapi` (https://apis.google.com/js/api.js) — khung Picker.
 *  - GIS (https://accounts.google.com/gsi/client) — hiện đã có sẵn access
 *    token từ server nên chỉ tải để Picker dùng chung, không xin token mới.
 *
 * Quyền truy cập: scope `drive.file` — Picker CHỈ thấy file do SuperRepo
 * tạo hoặc file người dùng đã mở bằng SuperRepo. Đây là giới hạn cố ý của
 * scope `drive.file` (quyền hẹp nhất), giao diện phải ghi rõ cho người dùng.
 *
 * Access token + API key KHÔNG hard-code: lấy từ server qua route
 * `GET /api/drive/token` (token nằm trong JWT của phiên, API key lấy từ
 * `NEXT_PUBLIC_GOOGLE_API_KEY` phía server).
 */

export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType: string;
}

export interface OpenPickerOptions {
  /** API key Google Cloud (NEXT_PUBLIC_GOOGLE_API_KEY, lấy qua /api/drive/token). */
  apiKey: string;
  /** Access token OAuth của Google (lấy qua /api/drive/token). */
  accessToken: string;
  /** Gọi khi người dùng chọn xong một file. */
  onPick: (file: PickedDriveFile) => void;
  /** Gọi khi người dùng đóng Picker mà không chọn file. */
  onCancel?: () => void;
}

/** Kiểu tối thiểu cho Google Picker API (chỉ những phần module này dùng). */
interface PickerDocsView {
  setIncludeFolders: (include: boolean) => PickerDocsView;
  setSelectFolderEnabled: (enabled: boolean) => PickerDocsView;
  setMimeTypes: (mimeTypes: string) => PickerDocsView;
}

interface PickerBuilder {
  addView: (view: unknown) => PickerBuilder;
  setOAuthToken: (token: string) => PickerBuilder;
  setDeveloperKey: (key: string) => PickerBuilder;
  setCallback: (cb: (data: PickerResponse) => void) => PickerBuilder;
  build: () => { setVisible: (visible: boolean) => void };
}

declare global {
  interface Window {
    gapi?: {
      load: (api: string, callback: () => void) => void;
    };
    google?: {
      picker?: {
        Action: { PICKED: string; CANCEL: string };
        DocsView: new (viewId?: string) => PickerDocsView;
        PickerBuilder: new () => PickerBuilder;
        Response: { ACTION: string; DOCUMENTS: string };
        Document: { ID: string; NAME: string; MIME_TYPE: string };
        ViewId: { DOCS: string };
      };
    };
  }
}

interface PickerResponse {
  [key: string]: unknown;
}

const GAPI_SRC = "https://apis.google.com/js/api.js";
const GIS_SRC = "https://accounts.google.com/gsi/client";

const loadedScripts = new Set<string>();

function loadScript(src: string): Promise<void> {
  if (loadedScripts.has(src)) return Promise.resolve();
  // Script đã có trong DOM (do lần tải trước) thì không tải lại.
  if (document.querySelector(`script[src="${src}"]`)) {
    loadedScripts.add(src);
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      loadedScripts.add(src);
      resolve();
    };
    script.onerror = () =>
      reject(new Error(`Không tải được thư viện Google (${src}). Kiểm tra lại mạng.`));
    document.head.appendChild(script);
  });
}

/**
 * Tải Google Picker API (gapi + GIS). Gọi lại nhiều lần cũng chỉ tải một lần.
 * Ném lỗi tiếng Việt khi không tải được script hoặc gapi chưa sẵn sàng.
 */
export async function loadGooglePicker(): Promise<void> {
  await loadScript(GAPI_SRC);
  await loadScript(GIS_SRC);
  await new Promise<void>((resolve, reject) => {
    const gapi = window.gapi;
    if (!gapi) {
      reject(new Error("Không tải được thư viện Google Picker. Thử tải lại trang."));
      return;
    }
    gapi.load("picker", () => resolve());
  });
}

/**
 * Mở hộp thoại Google Picker để chọn một file từ Drive của người dùng.
 * Cần `apiKey` + `accessToken` hợp lệ (lấy qua `GET /api/drive/token`).
 */
export async function openDrivePicker(options: OpenPickerOptions): Promise<void> {
  const { apiKey, accessToken, onPick, onCancel } = options;
  await loadGooglePicker();

  const pickerApi = window.google?.picker;
  if (!pickerApi) {
    throw new Error("Google Picker chưa sẵn sàng. Thử tải lại trang.");
  }

  const view = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
  view.setIncludeFolders(true);
  view.setSelectFolderEnabled(false);
  // Chỉ hiện file text / tài liệu Google — file nhị phân không xem được nội dung text.
  view.setMimeTypes(
    [
      "text/plain",
      "text/markdown",
      "text/csv",
      "application/vnd.google-apps.document",
      "application/vnd.google-apps.spreadsheet",
      "application/vnd.google-apps.presentation",
    ].join(","),
  );

  const picker = new pickerApi.PickerBuilder()
    .addView(view)
    .setOAuthToken(accessToken)
    .setDeveloperKey(apiKey)
    .setCallback((data: PickerResponse) => {
      const action = data[pickerApi.Response.ACTION] as string | undefined;
      if (action === pickerApi.Action.PICKED) {
        const docs = data[pickerApi.Response.DOCUMENTS] as
          | Array<Record<string, unknown>>
          | undefined;
        const doc = docs?.[0];
        const id = doc?.[pickerApi.Document.ID];
        if (typeof id === "string" && id) {
          onPick({
            id,
            name:
              typeof doc?.[pickerApi.Document.NAME] === "string"
                ? (doc[pickerApi.Document.NAME] as string)
                : "File không tên",
            mimeType:
              typeof doc?.[pickerApi.Document.MIME_TYPE] === "string"
                ? (doc[pickerApi.Document.MIME_TYPE] as string)
                : "",
          });
        }
      } else if (action === pickerApi.Action.CANCEL) {
        onCancel?.();
      }
    })
    .build();
  picker.setVisible(true);
}
