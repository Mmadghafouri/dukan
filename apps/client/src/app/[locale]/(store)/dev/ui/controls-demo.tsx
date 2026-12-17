"use client";

import { useState } from "react";
import { Checkbox } from "@/ui/checkbox";
import { Chip } from "@/ui/chip";
import { Radio, RadioGroup } from "@/ui/radio";
import { Segmented } from "@/ui/segmented";
import { Select } from "@/ui/select";
import { Stepper } from "@/ui/stepper";
import { Switch } from "@/ui/switch";
import { Tab, Tabs, TabsList, TabsPanel } from "@/ui/tabs";

const label = "text-xs font-bold tracking-wider text-text-label uppercase";
const row = "flex items-center gap-3 text-sm";

// Demo data from the TechHaus storefront and the product list filters
const categories = [
  { id: "all", name: "All", count: 212 },
  { id: "phones", name: "Phones", count: 96 },
  { id: "laptops", name: "Laptops", count: 44 },
  { id: "audio", name: "Audio", count: 38 },
];

export function ControlsDemo() {
  const [brands, setBrands] = useState({ Nova: true, Aurel: false });
  const [visible, setVisible] = useState(true);
  const [condition, setCondition] = useState("all");
  const [category, setCategory] = useState("phones");
  const [bank, setBank] = useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
      <div className="flex flex-col gap-3">
        <span className={label}>Checkbox</span>
        {(Object.keys(brands) as (keyof typeof brands)[]).map((b) => (
          <label key={b} className={row}>
            <Checkbox
              checked={brands[b]}
              onCheckedChange={(c) => setBrands((s) => ({ ...s, [b]: c }))}
            />
            {b}
          </label>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <span className={label} id="sort-label">
          Radio
        </span>
        <RadioGroup
          defaultValue="recommended"
          aria-labelledby="sort-label"
          className="flex flex-col gap-3"
        >
          {[
            ["recommended", "Recommended"],
            ["price-asc", "Price: low to high"],
            ["newest", "Newest"],
          ].map(([v, text]) => (
            <label key={v} className={row}>
              <Radio value={v} />
              {text}
            </label>
          ))}
        </RadioGroup>
      </div>

      <div className="flex flex-col gap-3">
        <span className={label}>Switch</span>
        <label className={row}>
          <Switch checked={visible} onCheckedChange={setVisible} />
          Visible to buyers
        </label>
      </div>

      <div className="flex flex-col gap-3">
        <span className={label}>Select</span>
        <Select
          aria-label="Bank"
          placeholder="Choose your bank"
          value={bank}
          onValueChange={setBank}
          items={[
            { value: "rafidain", label: "Rafidain Bank" },
            { value: "rasheed", label: "Rasheed Bank" },
            { value: "tbi", label: "Trade Bank of Iraq" },
          ]}
          className="max-w-xs"
        />
      </div>

      <div className="flex flex-col gap-3">
        <span className={label}>Segmented control</span>
        <Segmented
          aria-label="Condition"
          value={condition}
          onValueChange={setCondition}
          options={[
            { value: "all", label: "All" },
            { value: "new", label: "New" },
            { value: "used", label: "Used" },
          ]}
          className="max-w-xs"
        />
      </div>

      <div className="flex flex-col gap-3">
        <span className={label}>Stock stepper</span>
        <Stepper aria-label="Stock" defaultValue={12} min={0} max={999} />
      </div>

      <div className="flex flex-col gap-3 md:col-span-2">
        <span className={label}>Filter chips</span>
        {/* A swipe row on mobile, wrapping on desktop */}
        <div className="-mx-5 flex [scrollbar-width:none] gap-2 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:px-0">
          {categories.map((c) => (
            <Chip
              key={c.id}
              pressed={category === c.id}
              count={c.count}
              onClick={() => setCategory(c.id)}
            >
              {c.name}
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 md:col-span-2">
        <span className={label}>Tabs</span>
        <Tabs defaultValue="products">
          <TabsList>
            <Tab value="products">Products</Tab>
            <Tab value="reviews">Reviews</Tab>
            <Tab value="about">About</Tab>
          </TabsList>
          <TabsPanel value="products" className="pt-4 text-sm text-text-support">
            212 products from TechHaus.
          </TabsPanel>
          <TabsPanel value="reviews" className="pt-4 text-sm text-text-support">
            4.8 from 2,316 ratings.
          </TabsPanel>
          <TabsPanel value="about" className="pt-4 text-sm text-text-support">
            Ships from Erbil, 7-day returns.
          </TabsPanel>
        </Tabs>
      </div>
    </div>
  );
}
