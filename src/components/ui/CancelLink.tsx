import Link from "next/link";
import { cn } from "@/lib/utils";

/** A Link styled like a secondary button — used to cancel out of a form. */
export function CancelLink({
  href,
  children = "Cancel",
  className,
}: {
  href: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-gray-50",
        className,
      )}
    >
      {children}
    </Link>
  );
}
