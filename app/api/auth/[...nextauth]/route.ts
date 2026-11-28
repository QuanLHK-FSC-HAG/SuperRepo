/**
 * app/api/auth/[...nextauth]/route.ts — Endpoint xác thực của NextAuth v4.
 *
 * Đây là API v4 cho App Router: một handler `NextAuth(authOptions)` dùng
 * chung cho cả GET và POST. NextAuth tự lo toàn bộ luồng OAuth với Google
 * (signin / callback / signout / session / csrf...) dưới đường dẫn này.
 * KHÔNG dùng API v5 (`auth()` / `handlers`) ở đây.
 */
import NextAuth from "next-auth";

import { authOptions } from "@/lib/auth";

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
