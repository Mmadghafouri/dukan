import express from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { dbState } from "./lib/db.js";
import { buildSpec } from "./lib/openapi.js";
import { addressesPaths, addressesRouter } from "./modules/addresses/addresses.routes.js";
import { geocodePaths, geocodeRouter } from "./modules/addresses/geocode.routes.js";
import { authPaths, authRouter } from "./modules/auth/auth.routes.js";
import { googlePaths, googleRouter } from "./modules/auth/google.routes.js";
import { telegramPaths, telegramRouter } from "./modules/auth/telegram.routes.js";
import { cartPaths, cartRouter } from "./modules/cart/cart.routes.js";
import { catalogPaths, catalogRouter } from "./modules/catalog/catalog.routes.js";
import { productsPaths, productsRouter } from "./modules/catalog/products.routes.js";
import { homePaths, homeRouter } from "./modules/home/home.routes.js";
import { discountsPaths, discountsRouter } from "./modules/discounts/discounts.routes.js";
import { searchPaths, searchRouter } from "./modules/search/search.routes.js";
import { settingsPaths, settingsRouter } from "./modules/settings/settings.routes.js";
import { storesPaths, storesRouter } from "./modules/stores/stores.routes.js";
import { uploadsPaths, uploadsRouter } from "./modules/uploads/uploads.routes.js";
import { mePaths, meRouter } from "./modules/users/me.routes.js";
import { paymentsPaths, paymentsRouter } from "./modules/payments/payments.routes.js";
import { walletPaths, walletRouter } from "./modules/wallets/wallet.routes.js";
import { checkoutPaths, checkoutRouter } from "./modules/checkout/checkout.routes.js";
import { ordersPaths, ordersRouter } from "./modules/orders/orders.routes.js";
import { packagesPaths, packagesRouter } from "./modules/orders/packages.routes.js";
import {
  notificationsPaths,
  notificationsRouter,
} from "./modules/notifications/notifications.routes.js";
import { realtimePaths, realtimeRouter } from "./modules/realtime/realtime.routes.js";
import { requestsPaths, requestsRouter } from "./modules/requests/requests.routes.js";
import { reviewsPaths, reviewsRouter } from "./modules/reviews/reviews.routes.js";
import { questionsPaths, questionsRouter } from "./modules/questions/questions.routes.js";
import {
  translationsPaths,
  translationsRouter,
} from "./modules/translations/translations.routes.js";
import { listsPaths, listsRouter } from "./modules/lists/lists.routes.js";
import { visitsPaths, visitsRouter } from "./modules/visits/visits.routes.js";
import { jobsPaths, jobsRouter } from "./jobs/jobs.routes.js";
import { sellerDashboardPaths, sellerDashboardRouter } from "./modules/seller/dashboard.routes.js";
import { sellerOffersPaths, sellerOffersRouter } from "./modules/seller/offers.routes.js";
import { sellerPackagesPaths, sellerPackagesRouter } from "./modules/seller/packages.routes.js";
import { sellerProductsPaths, sellerProductsRouter } from "./modules/seller/products.routes.js";
import { sellerQuestionsPaths, sellerQuestionsRouter } from "./modules/seller/questions.routes.js";
import { sellerReviewsPaths, sellerReviewsRouter } from "./modules/seller/reviews.routes.js";
import { sellerStorePaths, sellerStoreRouter } from "./modules/seller/store.routes.js";
import { sellerWalletPaths, sellerWalletRouter } from "./modules/seller/wallet.routes.js";
import { adminCategoriesPaths, adminCategoriesRouter } from "./modules/admin/categories.routes.js";
import { adminDashboardPaths, adminDashboardRouter } from "./modules/admin/dashboard.routes.js";
import { adminOrdersPaths, adminOrdersRouter } from "./modules/admin/orders.routes.js";
import { adminProductsPaths, adminProductsRouter } from "./modules/admin/products.routes.js";
import { adminSettingsPaths, adminSettingsRouter } from "./modules/admin/settings.routes.js";
import { adminTypesPaths, adminTypesRouter } from "./modules/admin/types.routes.js";
import { adminUsersPaths, adminUsersRouter } from "./modules/admin/users.routes.js";
import { adminRequestsPaths, adminRequestsRouter } from "./modules/admin/requests.routes.js";
import { adminFinancePaths, adminFinanceRouter } from "./modules/admin/finance.routes.js";
import { adminDiscountsPaths, adminDiscountsRouter } from "./modules/admin/discounts.routes.js";
import { adminModerationPaths, adminModerationRouter } from "./modules/admin/moderation.routes.js";
import { adminHomePaths, adminHomeRouter } from "./modules/admin/home.routes.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { readLocale } from "./middleware/i18n.js";

const healthResponse = z.object({ ok: z.boolean(), db: z.enum(["up", "down"]) });

const paths: ZodOpenApiPathsObject = {
  "/api/health": {
    get: {
      summary: "Health check",
      responses: {
        "200": {
          description: "The server and the database are up",
          content: { "application/json": { schema: healthResponse } },
        },
        "503": {
          description: "The database is down",
          content: { "application/json": { schema: healthResponse } },
        },
      },
    },
  },
};

// Built separately from index.ts so tests (Supertest) can import the app without opening a port.
export function createApp() {
  const app = express();
  // Vercel's proxy sets X-Forwarded-For; trusting one hop makes req.ip the visitor's (rate limits).
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
    });
    next();
  });
  const spec = buildSpec({
    ...paths,
    ...authPaths,
    ...googlePaths,
    ...telegramPaths,
    ...mePaths,
    ...uploadsPaths,
    ...catalogPaths,
    ...productsPaths,
    ...searchPaths,
    ...storesPaths,
    ...homePaths,
    ...discountsPaths,
    ...settingsPaths,
    ...cartPaths,
    ...addressesPaths,
    ...geocodePaths,
    ...walletPaths,
    ...paymentsPaths,
    ...checkoutPaths,
    ...ordersPaths,
    ...packagesPaths,
    ...notificationsPaths,
    ...realtimePaths,
    ...translationsPaths,
    ...requestsPaths,
    ...reviewsPaths,
    ...questionsPaths,
    ...listsPaths,
    ...visitsPaths,
    ...jobsPaths,
    ...sellerDashboardPaths,
    ...sellerOffersPaths,
    ...sellerProductsPaths,
    ...sellerPackagesPaths,
    ...sellerWalletPaths,
    ...sellerQuestionsPaths,
    ...sellerReviewsPaths,
    ...sellerStorePaths,
    ...adminDashboardPaths,
    ...adminSettingsPaths,
    ...adminProductsPaths,
    ...adminCategoriesPaths,
    ...adminTypesPaths,
    ...adminOrdersPaths,
    ...adminUsersPaths,
    ...adminRequestsPaths,
    ...adminFinancePaths,
    ...adminDiscountsPaths,
    ...adminModerationPaths,
    ...adminHomePaths,
  });
  // Before express.json(): QStash signs the raw body.
  app.use("/internal/jobs", jobsRouter);
  app.use(express.json());
  app.use(readLocale);

  app.get("/api/health", (_req, res) => {
    const db = dbState();
    res.status(db === "up" ? 200 : 503).json({ ok: db === "up", db });
  });

  app.get("/api/openapi.json", (_req, res) => {
    res.json(spec);
  });

  app.use("/api/auth/google", googleRouter);
  app.use("/api/auth/telegram", telegramRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/me", meRouter);
  app.use("/api/uploads", uploadsRouter);
  app.use("/api/search", searchRouter);
  app.use("/api/stores", storesRouter);
  app.use("/api/home", homeRouter);
  app.use("/api/discounts", discountsRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/cart", cartRouter);
  app.use("/api/addresses", addressesRouter);
  app.use("/api/geocode", geocodeRouter);
  app.use("/api/wallet", walletRouter);
  app.use("/api/checkout", checkoutRouter);
  app.use("/api/payments", paymentsRouter);
  app.use("/api/orders", ordersRouter);
  app.use("/api/packages", packagesRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/realtime", realtimeRouter);
  app.use("/api/requests", requestsRouter);
  app.use("/api/reviews", reviewsRouter);
  app.use("/api/questions", questionsRouter);
  app.use("/api/translations", translationsRouter);
  app.use("/api/lists", listsRouter);
  app.use("/api/visits", visitsRouter);
  app.use("/api/products", productsRouter);
  app.use("/api/seller/dashboard", sellerDashboardRouter);
  app.use("/api/seller/offers", sellerOffersRouter);
  app.use("/api/seller/products", sellerProductsRouter);
  app.use("/api/seller/packages", sellerPackagesRouter);
  app.use("/api/seller/wallet", sellerWalletRouter);
  app.use("/api/seller/questions", sellerQuestionsRouter);
  app.use("/api/seller/reviews", sellerReviewsRouter);
  app.use("/api/seller/store", sellerStoreRouter);
  app.use("/api/admin/dashboard", adminDashboardRouter);
  app.use("/api/admin/settings", adminSettingsRouter);
  app.use("/api/admin/products", adminProductsRouter);
  app.use("/api/admin/types", adminTypesRouter);
  app.use("/api/admin/users", adminUsersRouter);
  app.use("/api/admin/requests", adminRequestsRouter);
  app.use("/api/admin/finance", adminFinanceRouter);
  app.use("/api/admin/discounts", adminDiscountsRouter);
  app.use("/api/admin/moderation", adminModerationRouter);
  app.use("/api/admin/home", adminHomeRouter);
  app.use("/api/admin", adminCategoriesRouter, adminOrdersRouter);
  app.use("/api", catalogRouter);
  app.use("/api", notFound);
  app.use(errorHandler);

  return app;
}
