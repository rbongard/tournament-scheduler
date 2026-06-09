import { cn } from "@/lib/utils";

/**
 * Renders the club logo. Uses a plain <img> (not next/image) because the source
 * may be a user-uploaded file served from the dynamic /api/club/logo route.
 */
export function ClubLogo({
  src,
  alt,
  size = 40,
  className,
}: {
  src: string;
  alt: string;
  size?: number;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      className={cn("object-contain", className)}
      style={{ width: size, height: size }}
    />
  );
}
