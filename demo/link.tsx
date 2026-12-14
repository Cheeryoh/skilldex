import type { ComponentProps } from "react";

export default function DemoLink({ href, ...props }: ComponentProps<"a">) {
  return <a {...props} href={href?.startsWith("/") ? `#${href}` : href} />;
}
