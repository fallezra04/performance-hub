import type { NextConfig } from "next";
import { hostname, networkInterfaces } from "node:os";

/**
 * Next.js memblokir aset dev (/_next/*) dari origin selain localhost.
 * Saat aplikasi dibuka dari HP lewat Wi-Fi, origin-nya berupa IP LAN mesin ini,
 * sehingga halaman tampil kosong karena JavaScript tidak pernah dimuat.
 *
 * Kumpulkan semua IPv4 non-internal secara otomatis agar tidak perlu mengubah
 * config setiap kali IP LAN berubah (mis. DHCP memberi alamat baru). Nama
 * komputer juga didaftarkan supaya URL seperti http://nama-pc:3000 atau
 * http://nama-pc.local:3000 tetap bisa memuat aset dev.
 */
function localNetworkHosts(): string[] {
  const hosts = new Set<string>();
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) hosts.add(entry.address);
    }
  }
  const name = hostname().trim().toLowerCase();
  if (name) {
    hosts.add(name);
    hosts.add(`${name}.local`);
  }
  return [...hosts];
}

function extraDevOrigins(): string[] {
  return (process.env.ALLOWED_DEV_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .filter(Boolean);
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: [...localNetworkHosts(), ...extraDevOrigins()],
};

export default nextConfig;
