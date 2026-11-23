import { Coins, Fish, Globe, IdCard, KeyRound, QrCode, Share2, Users, type LucideIcon } from "lucide-react";
import type { Lesson } from "@/data/academy";

export const LESSON_ICONS: Record<Lesson["icon"], LucideIcon> = {
  fish: Fish,
  coins: Coins,
  key: KeyRound,
  globe: Globe,
  qr: QrCode,
  users: Users,
  share: Share2,
  id: IdCard,
};
