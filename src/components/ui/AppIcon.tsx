/**
 * AppIcon — centralized icon component using Lucide React.
 *
 * Maps semantic icon names (previously Material Symbols strings) to
 * proper Lucide React components. Never renders raw strings to the DOM.
 *
 * Usage:
 *   <AppIcon name="favorite" className="h-6 w-6 text-secondary" />
 */

import {
  Heart,
  Leaf,
  Clock,
  BadgeCheck,
  Truck,
  Headphones,
  Star,
  ArrowRight,
  MessageCircle,
  MapPin,
  Mail,
  ChefHat,
  ShieldCheck,
  CheckCircle2,
  PartyPopper,
  ShoppingBag,
  AlertCircle,
  Loader2,
  ZoomIn,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Icon name ↔ Lucide component mapping ───────────────────────────────────
const iconMap = {
  // Why-choose-us section
  favorite: Heart,
  eco: Leaf,
  schedule: Clock,
  verified: BadgeCheck,
  local_shipping: Truck,
  support_agent: Headphones,

  // Navigation / CTA
  arrow_forward: ArrowRight,
  chat: MessageCircle,
  stars: Sparkles,

  // Contact / Footer
  location_on: MapPin,
  mail: Mail,

  // About section
  kitchen: ChefHat,
  verified_user: ShieldCheck,

  // Custom cake
  check_circle: CheckCircle2,
  celebration: PartyPopper,

  // Product cards
  shopping_bag: ShoppingBag,

  // Form validation
  error: AlertCircle,
  progress_activity: Loader2,

  // Gallery
  zoom_in: ZoomIn,
  close: X,

  // Testimonials / caroussel
  star: Star,
  chevron_left: ChevronLeft,
  chevron_right: ChevronRight,
} as const satisfies Record<string, LucideIcon>;

export type AppIconName = keyof typeof iconMap;

interface AppIconProps {
  name: AppIconName;
  className?: string;
  /** When true the icon carries meaning — adds aria-label. When false (default) it's decorative. */
  label?: string;
  /** Pass extra style (e.g. strokeWidth) */
  strokeWidth?: number;
}

export function AppIcon({
  name,
  className,
  label,
  strokeWidth = 1.75,
}: AppIconProps) {
  const Icon = iconMap[name];
  return (
    <Icon
      className={cn("shrink-0", className)}
      strokeWidth={strokeWidth}
      aria-hidden={!label}
      aria-label={label}
    />
  );
}

// Re-export raw Lucide components for places that need them directly
export { MessageCircle as WhatsAppIcon } from "lucide-react";
