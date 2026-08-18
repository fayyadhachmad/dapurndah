import { cn } from "@/lib/utils";
import { type LucideIcon } from "lucide-react";
import { ButtonHTMLAttributes, AnchorHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

interface BaseButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: React.ReactNode;
  /** Pass a Lucide icon component directly, e.g. icon={ArrowRight} */
  icon?: LucideIcon;
}

type ButtonProps = BaseButtonProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    as?: "button";
    href?: never;
    target?: never;
    rel?: never;
  };

type AnchorProps = BaseButtonProps &
  AnchorHTMLAttributes<HTMLAnchorElement> & {
    as: "a";
    href: string;
    target?: string;
    rel?: string;
  };

type Props = ButtonProps | AnchorProps;

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-on-primary shadow-md shadow-primary/20 hover:bg-primary/90 hover:shadow-lg hover:shadow-primary/40",
  secondary:
    "bg-secondary text-on-secondary shadow-sm hover:bg-secondary/90 hover:shadow-md",
  outline:
    "bg-transparent text-primary border-2 border-primary/20 hover:border-primary/40 hover:bg-primary/5",
  ghost: "bg-transparent text-primary hover:bg-primary/10",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "px-4 py-2 text-sm",
  md: "px-6 py-3 text-body-md",
  lg: "px-8 py-4 text-title-sm",
};

export function Button({
  variant = "primary",
  size = "lg",
  className,
  children,
  icon: Icon,
  ...props
}: Props) {
  const classes = cn(
    "inline-flex items-center justify-center gap-2 rounded-2xl font-body font-semibold transition-all duration-300 transform hover:-translate-y-0.5 cursor-pointer",
    variantClasses[variant],
    sizeClasses[size],
    className
  );

  if ((props as AnchorProps).as === "a") {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { as: _as, ...anchorProps } = props as AnchorProps & { as: "a" };
    return (
      <a className={classes} {...anchorProps}>
        {Icon && <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
        {children}
      </a>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { as: _as, ...buttonProps } = props as ButtonProps & { as?: "button" };
  return (
    <button className={classes} {...buttonProps}>
      {Icon && <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
      {children}
    </button>
  );
}
