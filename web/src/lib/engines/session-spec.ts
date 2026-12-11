import { SESSION_META } from "../domain";
import { formatDistance, formatPacePerKm } from "../format";
import type { PlanPhase, SessionSpec, SessionType } from "../types";
import { durationFor, paceFor } from "./pace";

export function sessionSpecFor(input: {
  type: SessionType;
  day: number;
  km: number;
  phase: PlanPhase;
  goalPace: number;
}): SessionSpec {
  const { type, day, km, goalPace } = input;
  const zone = SESSION_META[type].zone;
  const paceSec = paceFor(goalPace, type);
  const minutes = durationFor(km, paceSec);

  switch (type) {
    case "rest":
      return {
        dayOfWeek: day,
        type,
        title: "Istirahat",
        description: "Tidur 7-9 jam, mobilitas ringan 10 menit.",
        rationale: "Adaptasi terjadi saat istirahat.",
      };
    case "cross":
      return {
        dayOfWeek: day,
        type,
        title: "Cross training 40 menit",
        description: "Sepeda atau renang, intensitas Z1-Z2.",
        rationale: "Menambah volume aerobik dengan beban impact rendah.",
        durationMin: 40,
        targetZone: zone,
      };
    case "easy":
      return {
        dayOfWeek: day,
        type,
        title: `Easy ${formatDistance(km)}`,
        description: `Pace ${formatPacePerKm(paceSec)}. Napas masih bisa dipakai mengobrol.`,
        rationale: "Membangun kapiler dan mitokondria dengan beban rendah.",
        distanceKm: km,
        durationMin: minutes,
        targetPaceSecPerKm: paceSec,
        targetZone: zone,
      };
    case "recovery":
      return {
        dayOfWeek: day,
        type,
        title: `Recovery ${formatDistance(km)}`,
        description: `Sangat mudah, ${formatPacePerKm(paceSec)}. Boleh jalan bila perlu.`,
        rationale: "Aliran darah ringan mempercepat pemulihan tanpa menambah fatigue.",
        distanceKm: km,
        durationMin: minutes,
        targetPaceSecPerKm: paceSec,
        targetZone: zone,
      };
    case "long":
      return {
        dayOfWeek: day,
        type,
        title: `Long run ${formatDistance(km)}`,
        description: `${formatPacePerKm(paceSec)} stabil, minum tiap 20 menit.`,
        rationale:
          "Melatih daya tahan otot dan efisiensi pembakaran lemak. Dibatasi 30% volume mingguan agar beban tidak melonjak.",
        distanceKm: km,
        durationMin: minutes,
        targetPaceSecPerKm: paceSec,
        targetZone: zone,
      };
    case "tempo":
      return {
        dayOfWeek: day,
        type,
        title: `Tempo ${formatDistance(km)}`,
        description: `${formatPacePerKm(paceSec)} di Z3. Total ${formatDistance(
          km,
        )} termasuk 10 menit pemanasan.`,
        rationale: "Menaikkan ambang laktat sehingga pace lomba terasa lebih ringan.",
        distanceKm: km,
        durationMin: minutes,
        targetPaceSecPerKm: paceSec,
        targetZone: zone,
      };
    case "interval": {
      const reps = Math.max(3, Math.round((km * 1000) / 1200));
      return {
        dayOfWeek: day,
        type,
        title: `Interval ${formatDistance(km)}`,
        description: `${reps}×800 m di ${formatPacePerKm(
          paceSec,
        )} (Z4), jog 400 m di antaranya. Total ${formatDistance(km)}.`,
        rationale:
          "Merangsang VO2max. Sesi paling berat, beri jarak minimal 48 jam dari sesi kualitas lain.",
        distanceKm: km,
        durationMin: minutes,
        targetPaceSecPerKm: paceSec,
        targetZone: zone,
      };
    }
  }
}
