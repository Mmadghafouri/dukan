import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Every page except /api, Next.js internals and files with a dot (favicon.ico)
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
