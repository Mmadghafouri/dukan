import type { Types } from "mongoose";
import { inLocale } from "../../lib/translated.js";
import { Category } from "../catalog/category.model.js";
import { ProductType, visibleFields } from "../catalog/product-type.model.js";
import type { Locale } from "../users/user.model.js";

type Named = { category: Types.ObjectId };

/**
 * Names versions as the buyer picks them ("256 GB, Graphite"), in the language asked, for
 * products of any category. Empty for a product with nothing to pick.
 */
export async function variantNamer(products: Named[], locale: Locale) {
  const categories = await Category.find(
    { _id: { $in: products.map((p) => p.category) } },
    { productType: 1 },
  ).lean();
  const types = await ProductType.find({
    _id: { $in: categories.map((c) => c.productType) },
  }).lean();
  const typeOf = new Map(
    categories.map((c) => [String(c._id), types.find((t) => t._id.equals(c.productType))]),
  );
  return (product: Named, axes: unknown) => {
    const values = axes as Record<string, string>;
    const type = typeOf.get(String(product.category));
    return (type ? visibleFields(type) : [])
      .filter((f) => values[f.key] !== undefined)
      .map((f) => {
        const choice = f.choices?.find((c) => c.key === values[f.key]);
        return choice ? inLocale(choice.label, locale) : values[f.key]!;
      })
      .join(", ");
  };
}
