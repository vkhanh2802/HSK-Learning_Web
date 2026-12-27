import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authEnabled, verifySessionValue } from "@/lib/auth";
import { isAuthPage } from "@/lib/authPaths";

/**
 * Khi bật đăng nhập: mọi trang, server action và API đều cần cookie session có chữ ký đúng.
 * Đây chỉ là lớp chặn ngoài; phiên còn hiệu lực không và của ai thì từng trang/action hỏi lại qua `requireUserId`.
 */
export function proxy(request: NextRequest) {
  if (!authEnabled()) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  if (isAuthPage(pathname)) return NextResponse.next();
  if (verifySessionValue(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  // API / server action trả 401 thay vì chuyển trang.
  if (pathname.startsWith("/api/") || request.method !== "GET")
    return NextResponse.json({ error: "Chưa đăng nhập / Not signed in" }, { status: 401 });
  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Bỏ qua file tĩnh: code/ảnh của Next, ảnh minh hoạ, giọng đọc, nét chữ, icon, manifest và service worker (trình duyệt tải manifest không kèm cookie).
  matcher: ["/((?!_next/static|_next/image|images/|icons/|audio/|strokes/|favicon.ico|apple-icon.png|manifest.webmanifest|sw.js).*)"],
};
