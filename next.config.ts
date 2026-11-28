import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,

  // `mem0ai` (adapter Memory, Giai đoạn 4) để ngoài bundle của Next:
  // bản OSS của gói này import động hàng loạt vector-store/reranker
  // tùy chọn (weaviate-client, zeroentropy, ...) vốn KHÔNG được cài —
  // Next sẽ lỗi build "Module not found" nếu cố bundle nó. Để external
  // thì Node chỉ resolve các import động đó lúc chạy thật, và chỉ khi
  // người dùng bật đúng vector store đó (mặc định của repo dùng vector
  // store local "memory" nên không chạm tới các gói tùy chọn này).
  // Xem lib/adapters/memory/mem0.ts.
  serverExternalPackages: ["mem0ai"],
};

export default nextConfig;
