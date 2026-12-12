import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  FileText,
  Handshake,
  ImagePlus,
  KeyRound,
  Link2,
  MapPin,
  Package,
  PawPrint,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  UserRound,
  Wallet,
  X,
} from "lucide-react-native";
import { View } from "react-native";
import { colors } from "./theme";

const icons = {
  arrowLeft: ArrowLeft,
  arrowRight: ArrowRight,
  bell: Bell,
  calendar: CalendarDays,
  camera: Camera,
  check: Check,
  checkCircle: CheckCircle2,
  chevronRight: ChevronRight,
  documents: FileText,
  handshake: Handshake,
  image: ImagePlus,
  keys: KeyRound,
  link: Link2,
  pin: MapPin,
  package: Package,
  pets: PawPrint,
  plus: Plus,
  refresh: RefreshCw,
  search: Search,
  send: Send,
  shield: ShieldCheck,
  filters: SlidersHorizontal,
  electronics: Smartphone,
  sparkles: Sparkles,
  user: UserRound,
  bags: Wallet,
  close: X,
};
export type IconName = keyof typeof icons;

/** Icons here accompany visible labels; the parent owns the accessible name. */
export function Icon({
  name,
  size = 20,
  color = colors.ink,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const Glyph = icons[name];
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <Glyph size={size} color={color} strokeWidth={1.8} />
    </View>
  );
}
