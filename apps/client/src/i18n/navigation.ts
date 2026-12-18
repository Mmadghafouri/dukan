import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Locale-aware Link and router: links keep the current locale's prefix.
export const { Link, getPathname, usePathname, useRouter } = createNavigation(routing);
