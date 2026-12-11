"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Footprints,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { GOALS, GOAL_ORDER, MODE_META, sexLabel } from "@/lib/domain";
import { addDays, daysBetween, formatDateLong, isoDate, weekdayShort } from "@/lib/format";
import { generateBackendKey } from "@/lib/profile";
import type { AthleteProfile, GoalDistance, PlanMode, Sex } from "@/lib/types";
import { Button, Card, cn, Field, inputClass, SelectPill } from "./ui";

const STEP_TITLES = ["Data dasar", "Mode latihan", "Jadwal latihan"];

function parseTargetTime(raw: string): number | null {
  const text = raw.trim();
  if (text === "") return null;
  const parts = text.split(":").map((part) => Number.parseInt(part.trim(), 10));
  if (parts.some((part) => !Number.isFinite(part))) return null;
  if (parts.length === 2) {
    const [first, second] = parts;
    if (first <= 0 || second < 0 || second > 59) return null;
    return first < 60 ? first * 60 + second : first * 3600 + second * 60;
  }
  if (parts.length === 3) {
    const [hours, minutes, seconds] = parts;
    if (hours < 0 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
      return null;
    }
    return hours * 3600 + minutes * 60 + seconds;
  }
  return null;
}

export function Onboarding({ onComplete }: { onComplete: (profile: AthleteProfile) => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [age, setAge] = useState("22");
  const [weight, setWeight] = useState("60");
  const [sex, setSex] = useState<Sex>("male");
  const [goal, setGoal] = useState<GoalDistance>("10K");
  const [mode, setMode] = useState<PlanMode>("daily");
  const [raceDate, setRaceDate] = useState(() => isoDate(addDays(new Date(), 84)));
  const [target, setTarget] = useState("");
  const [injury, setInjury] = useState("");
  const [days, setDays] = useState<number[]>([2, 4, 6]);
  const [error, setError] = useState<string | null>(null);

  const weeks = useMemo(
    () =>
      mode === "race"
        ? Math.max(0, Math.floor(daysBetween(new Date(), raceDate) / 7))
        : 0,
    [mode, raceDate],
  );
  const today = isoDate(new Date());
  const minDate = isoDate(addDays(new Date(), 21));
  const maxDate = isoDate(addDays(new Date(), 500));

  function next() {
    if (step === 0) {
      const parsedAge = Number.parseInt(age, 10);
      const parsedWeight = Number.parseFloat(weight.replace(",", "."));
      if (name.trim() === "") return setError("Nama tidak boleh kosong.");
      if (!Number.isFinite(parsedAge) || parsedAge < 12 || parsedAge > 90) {
        return setError("Umur harus antara 12 dan 90.");
      }
      if (!Number.isFinite(parsedWeight) || parsedWeight < 35 || parsedWeight > 150) {
        return setError("Berat badan harus antara 35 dan 150 kg.");
      }
      setError(null);
      setStep(1);
      return;
    }

    if (step === 1) {
      if (mode === "race") {
        if (daysBetween(new Date(), raceDate) < 21) {
          return setError("Tanggal lomba minimal 3 minggu dari sekarang.");
        }
        if (target.trim() !== "" && parseTargetTime(target) == null) {
          return setError("Format target waktu tidak valid. Contoh: 50:00 atau 1:45:00.");
        }
      }
      setError(null);
      setStep(2);
      return;
    }

    if (days.length < 2) return setError("Pilih minimal 2 hari latihan.");
    if (
      mode === "race" &&
      days.length > GOALS[goal].maxSessionsPerWeek + 1
    ) {
      return setError(
        `Untuk ${GOALS[goal].label}, pilih maksimal ${GOALS[goal].maxSessionsPerWeek + 1} hari agar ada hari istirahat.`,
      );
    }

    const profile: AthleteProfile = {
      name: name.trim(),
      age: Number.parseInt(age, 10),
      sex,
      weightKg: Number.parseFloat(weight.replace(",", ".")),
      goal,
      mode,
      raceDate: mode === "race" ? raceDate : null,
      targetTimeSec: mode === "race" ? parseTargetTime(target) : null,
      daysAvailable: [...days].sort((a, b) => a - b),
      injuryNotes: injury.trim() === "" ? null : injury.trim(),
      backendKey: generateBackendKey(),
      createdAt: new Date().toISOString(),
    };
    onComplete(profile);
  }

  return (
    <div className="min-h-screen bg-bg">
      <div className="mx-auto grid min-h-screen max-w-6xl lg:grid-cols-[1fr_470px]">
        <div className="relative hidden flex-col justify-between overflow-hidden border-r border-line p-12 lg:flex">
          <div
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              background:
                "radial-gradient(600px 400px at 20% 10%, rgba(200,255,61,0.12), transparent 65%), radial-gradient(500px 400px at 80% 80%, rgba(76,201,240,0.12), transparent 65%)",
            }}
          />
          <div className="relative flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-volt text-on-volt">
              <Zap className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-bold text-text">Performance Hub</p>
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">
                Analyze Your Training
              </p>
            </div>
          </div>

          <div className="relative max-w-md">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-volt">
              Rule engine + AI coach
            </p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-tight text-text">
              Latihan yang mengikuti data, bukan tebakan.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              Volume, fase, dan hari istirahat disusun oleh mesin aturan yang
              deterministik. AI hanya memperhalus detail sesi, lalu hasilnya
              divalidasi ulang.
            </p>

            <ul className="mt-8 space-y-4">
              {[
                {
                  icon: ShieldCheck,
                  title: "Aman secara beban",
                  body: "Kenaikan volume maksimal 10% per minggu, long run maksimal 35%, deload tiap minggu ke-4.",
                },
                {
                  icon: Sparkles,
                  title: "AI sebagai pelengkap",
                  body: "Kalau Gemini gagal atau melanggar aturan, rencana rule-based tetap dipakai.",
                },
                {
                  icon: Footprints,
                  title: "Terhubung Strava",
                  body: "Aktivitas dibaca sekali, disimpan lokal di browser. Tidak ada data yang ditulis balik.",
                },
              ].map((item) => (
                <li key={item.title} className="flex gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-volt">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-text">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="relative text-[11px] text-muted">
            Data profil dan latihan tersimpan di perangkat ini. Kunci Strava tetap di server.
          </p>
        </div>

        <div className="flex flex-col justify-center px-5 py-10 sm:px-8">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-6 flex items-center justify-between lg:hidden">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-volt text-on-volt">
                  <Zap className="h-4 w-4" />
                </span>
                <span className="text-sm font-bold text-text">Performance Hub</span>
              </div>
              <span className="text-[11px] text-muted">
                Langkah {step + 1}/3
              </span>
            </div>

            <div className="mb-7 hidden items-center justify-between lg:flex">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                {STEP_TITLES[step]}
              </p>
              <p className="text-[11px] text-muted">Langkah {step + 1}/3</p>
            </div>

            <div className="mb-7 flex gap-1.5">
              {[0, 1, 2].map((index) => (
                <span
                  key={index}
                  className={cn(
                    "h-[3px] flex-1 rounded-full",
                    index <= step ? "bg-volt" : "bg-line",
                  )}
                />
              ))}
            </div>

            {step === 0 ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-text">
                    Mulai dari data dasar
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Dipakai untuk menghitung beban latihan dan zona heart rate.
                    Tidak ada yang dikirim ke Strava.
                  </p>
                </div>

                <Field label="Nama panggilan">
                  <input
                    className={inputClass}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Mis. Rafi"
                    autoFocus
                  />
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Umur">
                    <input
                      className={inputClass}
                      value={age}
                      inputMode="numeric"
                      onChange={(event) => setAge(event.target.value)}
                    />
                  </Field>
                  <Field label="Berat (kg)">
                    <input
                      className={inputClass}
                      value={weight}
                      inputMode="decimal"
                      onChange={(event) => setWeight(event.target.value)}
                    />
                  </Field>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                    Jenis kelamin
                  </p>
                  <div className="flex gap-2">
                    {(["male", "female"] as Sex[]).map((value) => (
                      <SelectPill
                        key={value}
                        label={sexLabel(value)}
                        selected={sex === value}
                        onClick={() => setSex(value)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-text">
                    Mau latihan untuk apa?
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Pilih kejar lomba atau latihan harian. Anda bisa mengubahnya
                    kapan saja dari Pengaturan.
                  </p>
                </div>

                <div className="grid gap-2">
                  {(["daily", "race"] as PlanMode[]).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={mode === value}
                      onClick={() => setMode(value)}
                      className={cn(
                        "rounded-xl border px-4 py-3 text-left transition",
                        mode === value
                          ? "border-volt bg-volt/10"
                          : "border-line bg-surface-high hover:border-muted/60",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={cn(
                            "text-sm font-semibold",
                            mode === value ? "text-volt" : "text-text",
                          )}
                        >
                          {MODE_META[value].label}
                        </p>
                        <span
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded-full border",
                            mode === value
                              ? "border-volt bg-volt text-on-volt"
                              : "border-muted/50",
                          )}
                        >
                          {mode === value ? <Check className="h-2.5 w-2.5" /> : null}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {MODE_META[value].description}
                      </p>
                    </button>
                  ))}
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                    {mode === "race" ? "Jarak lomba" : "Fokus jarak"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {GOAL_ORDER.map((value) => (
                      <SelectPill
                        key={value}
                        label={GOALS[value].label}
                        selected={goal === value}
                        onClick={() => setGoal(value)}
                        className="justify-center"
                      />
                    ))}
                  </div>
                  {mode === "daily" ? (
                    <p className="mt-2 text-[11px] leading-relaxed text-muted">
                      Dipakai untuk menentukan volume mingguan dan porsi sesi
                      kualitas. Bukan tanggal lomba.
                    </p>
                  ) : null}
                </div>

                {mode === "race" ? (
                  <>
                    <Field label="Tanggal lomba" hint="Minimal 3 minggu dari hari ini.">
                      <div className="relative">
                        <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                        <input
                          type="date"
                          className={cn(inputClass, "pl-10")}
                          value={raceDate}
                          min={minDate}
                          max={maxDate}
                          onChange={(event) => {
                            if (event.target.value) setRaceDate(event.target.value);
                          }}
                        />
                      </div>
                    </Field>

                    <Card className="flex items-center justify-between px-3.5 py-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.1em] text-muted">
                          Perkiraan program
                        </p>
                        <p className="mt-0.5 text-sm font-medium text-text">
                          {formatDateLong(raceDate)}
                        </p>
                      </div>
                      <span className="rounded-full border border-volt/30 bg-volt/10 px-2.5 py-1 text-xs font-semibold text-volt">
                        {weeks} minggu
                      </span>
                    </Card>

                    <Field
                      label="Target waktu (opsional)"
                      hint="Mis. 50:00 untuk 10K, atau 1:45 untuk half marathon."
                    >
                      <input
                        className={inputClass}
                        value={target}
                        onChange={(event) => setTarget(event.target.value)}
                        placeholder="50:00"
                      />
                    </Field>
                  </>
                ) : (
                  <Card className="p-4">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-volt" />
                      <p className="text-sm font-semibold text-text">
                        Jadwal harian 8 minggu
                      </p>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted">
                      Easy run, long run, sesi kualitas, dan hari istirahat
                      disusun otomatis. Setiap hari bisa Anda ubah dari tab
                      Rencana, lalu blok baru bisa ditambah 4 minggu sekaligus.
                    </p>
                  </Card>
                )}

                <Field label="Riwayat cedera (opsional)">
                  <textarea
                    className={cn(inputClass, "min-h-[72px] resize-y")}
                    value={injury}
                    onChange={(event) => setInjury(event.target.value)}
                    placeholder="Mis. nyeri lutut 2025, sudah pulih"
                  />
                </Field>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-text">
                    Hari yang bisa dipakai
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Sisanya otomatis jadi hari istirahat. Minimal satu hari
                    istirahat penuh selalu disisipkan.
                  </p>
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                    const selected = days.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setDays((current) =>
                            current.includes(day)
                              ? current.filter((value) => value !== day)
                              : [...current, day],
                          )
                        }
                        className={cn(
                          "flex h-14 flex-col items-center justify-center gap-1 rounded-lg border text-[11px] font-semibold transition",
                          selected
                            ? "border-volt bg-volt text-on-volt"
                            : "border-line bg-surface-high text-muted hover:border-muted/60",
                        )}
                      >
                        {weekdayShort(day)}
                        {selected ? <Check className="h-3 w-3" /> : null}
                      </button>
                    );
                  })}
                </div>

                <Card className="p-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-volt" />
                    <p className="text-sm font-semibold text-text">Cara kerja</p>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    {mode === "daily"
                      ? "Mesin aturan menyusun blok 8 minggu: easy run mendominasi, long run di hari terakhir, maksimal 2 sesi kualitas, dan minimal satu hari istirahat. Deload otomatis tiap minggu ke-4, dan setiap hari bisa diubah setelah jadwal dibuat."
                      : "Mesin aturan menyusun kerangka: volume naik maksimal 10% per minggu, long run maksimal 35%, minimal satu hari istirahat. Gemini hanya memperhalus detail sesi, lalu hasilnya divalidasi ulang. Kalau AI gagal, rencana tetap ada."}
                  </p>
                </Card>
              </div>
            ) : null}

            {error ? (
              <p className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                {error}
              </p>
            ) : null}

            <div className="mt-6 flex gap-2.5">
              {step > 0 ? (
                <Button
                  label="Kembali"
                  variant="secondary"
                  icon={<ArrowLeft className="h-4 w-4" />}
                  onClick={() => {
                    setError(null);
                    setStep((value) => value - 1);
                  }}
                  className="flex-1"
                />
              ) : null}
              <Button
                label={step === 2 ? "Simpan profil" : "Lanjut"}
                icon={step === 2 ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
                onClick={next}
                className={step > 0 ? "flex-[2]" : "w-full"}
              />
            </div>

            <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
              {today} · Data hanya tersimpan di browser ini.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
