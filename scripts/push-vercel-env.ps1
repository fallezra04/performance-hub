<#
.SYNOPSIS
  Dorong environment variable dari web/.env ke project Vercel.

.DESCRIPTION
  Membaca web/.env (file ini gitignored, jadi tidak ikut deploy), lalu
  mendaftarkan setiap variabel ke Vercel untuk environment yang dipilih.
  Variabel yang sudah ada dihapus dulu supaya nilainya benar-benar diganti.

.EXAMPLE
  # Cek dulu apa yang akan dikirim, tanpa menyentuh Vercel
  powershell -File scripts/push-vercel-env.ps1 -DryRun

.EXAMPLE
  # Kirim ke Production dan Preview, lalu redeploy lewat dashboard
  powershell -File scripts/push-vercel-env.ps1

.NOTES
  Butuh Vercel CLI yang sudah login (`npx vercel login`) dan project yang
  sudah di-link (`npx vercel link`) di folder web/.
#>
[CmdletBinding()]
param(
  [string]$EnvFile = "",
  [string[]]$Targets = @("production", "preview"),
  [string[]]$Skip = @("PUBLIC_BASE_URL", "DATA_DIR"),
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

if (-not $EnvFile) {
  $EnvFile = Join-Path (Split-Path -Parent $PSScriptRoot) "web\.env"
}
$webDir = Split-Path -Parent $EnvFile

if (-not (Test-Path $EnvFile)) {
  throw "File env tidak ditemukan: $EnvFile"
}

# --- baca KEY=VALUE, abaikan komentar dan baris kosong -----------------
$vars = [ordered]@{}
foreach ($line in Get-Content $EnvFile) {
  $trimmed = $line.Trim()
  if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
  $index = $trimmed.IndexOf("=")
  if ($index -lt 1) { continue }
  $name = $trimmed.Substring(0, $index).Trim()
  $value = $trimmed.Substring($index + 1).Trim()
  if ($name -in $Skip) { continue }
  if (-not $value) { continue }
  $vars[$name] = $value
}

if ($vars.Count -eq 0) {
  throw "Tidak ada variabel yang bisa dikirim dari $EnvFile"
}

function Show-Value([string]$value) {
  if ($value.Length -le 8) { return "***" }
  return $value.Substring(0, 4) + "…" + $value.Substring($value.Length - 4)
}

Write-Host "Sumber : $EnvFile"
Write-Host "Target : $($Targets -join ', ')"
Write-Host "Jumlah : $($vars.Count) variabel"
Write-Host ""

if ($DryRun) {
  foreach ($name in $vars.Keys) {
    Write-Host ("  {0,-38} {1}" -f $name, (Show-Value $vars[$name]))
  }
  Write-Host ""
  Write-Host "Mode -DryRun: tidak ada perubahan dikirim ke Vercel."
  return
}

# --- pastikan CLI ada, login, dan project sudah di-link -----------------
& npx --yes vercel@latest --version | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw "Vercel CLI tidak bisa dijalankan. Coba `npx vercel --version` manual."
}

$who = & npx --yes vercel@latest whoami 2>&1
if ($LASTEXITCODE -ne 0 -or ($who -join " ") -match "Logged out") {
  throw "Belum login ke Vercel. Jalankan dulu: npx vercel login"
}

if (-not (Test-Path (Join-Path $webDir ".vercel\project.json"))) {
  throw "Project belum di-link. Jalankan dulu di folder web/: npx vercel link"
}

$failed = @()
foreach ($target in $Targets) {
  foreach ($name in $vars.Keys) {
    $value = $vars[$name]
    Write-Host ("[{0}] {1} …" -f $target, $name) -NoNewline

    & npx --yes vercel@latest env rm $name $target --yes 2>&1 | Out-Null
    $value | & npx --yes vercel@latest env add $name $target 2>&1 | Out-Null

    if ($LASTEXITCODE -eq 0) {
      Write-Host " ok"
    }
    else {
      Write-Host " GAGAL"
      $failed += "$target/$name"
    }
  }
}

Write-Host ""
if ($failed.Count -gt 0) {
  Write-Host "Variabel gagal dikirim:" -ForegroundColor Yellow
  $failed | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
  Write-Host "Coba tambahkan manual di dashboard Vercel."
  exit 1
}

Write-Host "Selesai. Langkah berikutnya:" -ForegroundColor Green
Write-Host "  1. Buka Deployments -> ... -> Redeploy (env baru hanya dipakai deployment baru)."
Write-Host "  2. Cek https://<domain-kamu>/api/health -> strava/ai harus 'configured'."
