import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { clearsCatalog } from "../../lib/catalog-cache.js";
import { translatedSchema } from "../../lib/translated.js";

const categorySchema = new Schema(
  {
    name: { type: translatedSchema, required: true },
    slug: { type: String, required: true, unique: true },
    // None for a top-level department.
    parent: { type: Schema.Types.ObjectId, ref: "Category", index: true },
    icon: String,
    image: String,
    productType: { type: Schema.Types.ObjectId, ref: "ProductType", required: true },
  },
  { timestamps: true },
);

categorySchema.plugin(clearsCatalog);
export const Category = model("Category", categorySchema);
export type CategoryDoc = HydratedDocument<InferSchemaType<typeof categorySchema>>;

export type CategoryNode = { category: CategoryDoc; children: CategoryNode[] };

/** Every category, nested under its parent, oldest first. */
export async function categoryTree(): Promise<CategoryNode[]> {
  const nodes = (await Category.find().sort({ _id: 1 })).map((category): CategoryNode => ({
    category,
    children: [],
  }));
  const byId = new Map(nodes.map((node) => [node.category.id as string, node]));
  const roots: CategoryNode[] = [];
  for (const node of nodes) {
    const { parent } = node.category;
    (parent ? byId.get(String(parent))?.children : roots)?.push(node);
  }
  return roots;
}
