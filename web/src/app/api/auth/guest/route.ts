import { NextResponse } from "next/server";
import { baseUrlFrom } from "@/server/config";

/**
 * Mode tamu menjaga aplikasi tetap bisa dipakai tanpa akun. Cookie ini membuat
 * halaman utama tidak mengarahkan ke /login.
 *
 * Redirect dibentuk dari host yang dipakai pengunjung (bukan localhost), agar
 * tombol ini juga bekerja saat aplikasi dibuka dari HP lewat Wi-Fi.
 */
export async function POST(request: Request) {
  const baseUrl = baseUrlFrom(request);
  const response = NextResponse.redirect(new URL("/", baseUrl), {
    status: 303,
  });
  response.cookies.set({
    name: "ph_guest",
    value: "1",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    // Hanya tandai aman bila halaman memang dibuka lewat HTTPS; kalau tidak,
    // browser akan menolak cookie saat diuji lewat http://IP-LAN:3000.
    secure: baseUrl.startsWith("https://"),
  });
  return response;
}
