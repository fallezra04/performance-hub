import { NextResponse } from "next/server";

/**
 * Mode tamu menjaga aplikasi tetap bisa dipakai saat provider Google belum
 * diaktifkan. Cookie ini membuat halaman utama tidak mengarahkan ke /login.
 */
export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/", request.url), {
    status: 303,
  });
  response.cookies.set({
    name: "ph_guest",
    value: "1",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
