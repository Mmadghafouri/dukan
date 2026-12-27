import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Every page except /api, Next.js internals, the generated icons (app/icon.tsx and the like) and
  // files with a dot
  matcher: "/((?!api|_next|_vercel|icon|apple-icon|opengraph-image|.*\\..*).*)",
};
