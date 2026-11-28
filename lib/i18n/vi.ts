/**
 * Chuỗi tiếng Việt dùng chung toàn app (Giai đoạn 1).
 * Nhóm khác chỉ import từ đây, không tự viết chuỗi lẻ tẻ trong component.
 */

export const vi = {
  app: {
    name: "SuperRepo",
    title: "SuperRepo — AI Workspace",
    description:
      "Không gian làm việc AI tổng hợp: Chat, Tài liệu, Nghiên cứu, Lập trình, Trí nhớ, Giáo dục, Drive và Dự án.",
    greeting: "Chào mừng trở lại",
    greetingSub: "Chọn một module bên dưới để bắt đầu làm việc.",
  },
  nav: {
    dashboard: "Dashboard",
    chat: "Chat",
    documents: "Tài liệu",
    research: "Nghiên cứu",
    coding: "Lập trình",
    memory: "Trí nhớ",
    education: "Giáo dục",
    drive: "Drive",
    projects: "Dự án",
    settings: "Cài đặt",
  },
  modules: {
    dashboard: {
      name: "Dashboard",
      description: "Tổng quan toàn bộ workspace và trạng thái từng module.",
    },
    chat: {
      name: "Chat",
      description: "Trò chuyện với AI (Gemini free, OpenRouter free, Ollama) + BYOK.",
    },
    documents: {
      name: "Tài liệu",
      description: "Đọc, tóm tắt và hỏi đáp trên PDF/DOCX qua Google Drive.",
    },
    research: {
      name: "Nghiên cứu",
      description: "Agent nghiên cứu sâu, báo cáo có trích dẫn nguồn.",
    },
    coding: {
      name: "Lập trình",
      description: "Coding agent: đọc repo GitHub, sửa code, chạy lệnh.",
    },
    memory: {
      name: "Trí nhớ",
      description: "Trí nhớ dài hạn cho AI: lưu và gợi lại ngữ cảnh.",
    },
    education: {
      name: "Giáo dục",
      description: "Không gian ghi chú nghiên cứu khoa học AI đa năng.",
    },
    drive: {
      name: "Drive",
      description: "Duyệt và quản lý file Google Drive của bạn.",
    },
    projects: {
      name: "Dự án",
      description: "Quản lý dự án và tài liệu liên quan.",
    },
    settings: {
      name: "Cài đặt",
      description: "Tài khoản, API key (BYOK) và tùy chọn workspace.",
    },
  },
  status: {
    configured: "Đã cấu hình",
    notConfigured: "Chưa cấu hình",
    unsupportedOnVercel: "Không chạy trên Vercel",
    laterPhase: "Giai đoạn sau",
    tempLocal: "Bản tạm — chỉ lưu trên trình duyệt này",
  },
  actions: {
    save: "Lưu",
    saved: "Đã lưu",
    cancel: "Hủy",
    open: "Mở",
    backToDashboard: "Về Dashboard",
    toggleTheme: "Đổi giao diện sáng/tối",
    clear: "Xóa",
  },
  education: {
    title: "Ghi chú nghiên cứu",
    description:
      "Không gian đa năng cho nghiên cứu khoa học AI bất kỳ — chưa gắn với môn học hay lĩnh vực cụ thể nào, đang chờ định hướng.",
    tempNotice: "Bản tạm — chỉ lưu trên trình duyệt này, đang chờ định hướng.",
    fieldTitle: "Tiêu đề",
    fieldQuestion: "Câu hỏi nghiên cứu",
    fieldHypothesis: "Giả thuyết",
    fieldNotes: "Ghi chú",
    placeholderTitle: "Ví dụ: So sánh hiệu quả hai mô hình tóm tắt văn bản",
    placeholderQuestion: "Ví dụ: Mô hình nào tóm tắt chính xác hơn trên tập dữ liệu X?",
    placeholderHypothesis: "Ví dụ: Mô hình A cho độ chính xác cao hơn mô hình B khoảng 5%.",
    placeholderNotes: "Ghi lại ý tưởng, kết quả thử nghiệm, tài liệu tham khảo…",
  },
  placeholder: {
    title: "Module này đang được xây dựng",
    description:
      "Khung nền đã sẵn sàng. Nội dung và kết nối của module này thuộc giai đoạn sau, nhóm phụ trách sẽ triển khai tiếp.",
  },
} as const;

export type ViStrings = typeof vi;
