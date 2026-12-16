import { MATE_APPLICATION_GENDERS, MATE_STYLES, normalizeMatePhone } from "./mate";
import type { MateProfile } from "./mate-activities";

/** 개인 페이지와 관리자 화면이 함께 쓰는 지원 정보 검증. 잘못된 값이 있으면 null */
export function mateProfilePatch(value: unknown): Partial<MateProfile> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const patch: Partial<MateProfile> = {};
  for (const [key, raw] of Object.entries(value)) {
    const text = typeof raw === "string" ? raw.trim() : "";
    switch (key) {
      case "name":
        if (!text || text.length > 60) return null;
        patch.name = text;
        break;
      case "sns_id": {
        const id = text.replace(/^@/, "").toLowerCase();
        if (!/^[a-z0-9._]{1,30}$/.test(id)) return null;
        patch.sns_id = id;
        break;
      }
      case "phone": {
        const phone = normalizeMatePhone(text);
        if (!/^\d{8,15}$/.test(phone)) return null;
        patch.phone = phone;
        break;
      }
      case "address":
        if (!text || text.length > 240) return null;
        patch.address = text;
        break;
      case "gender":
        if (!Object.hasOwn(MATE_APPLICATION_GENDERS, text)) return null;
        patch.gender = text as keyof typeof MATE_APPLICATION_GENDERS;
        break;
      case "height_cm":
        if (!/^\d{2,3}(\.\d)?$/.test(text) || Number(text) < 50 || Number(text) > 260) return null;
        patch.height_cm = Number(text);
        break;
      case "feed_styles":
        if (!Object.hasOwn(MATE_STYLES, text)) return null;
        patch.feed_styles = [text as keyof typeof MATE_STYLES];
        break;
      default:
        return null;
    }
  }
  return patch;
}
