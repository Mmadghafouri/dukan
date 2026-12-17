"use client";

import { useState } from "react";
import { Button } from "@/ui/button";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTrigger } from "@/ui/dialog";
import { Field } from "@/ui/field";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/ui/menu";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/ui/popover";
import { Radio, RadioGroup } from "@/ui/radio";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/ui/sheet";

export function OverlaysDemo() {
  const [sort, setSort] = useState("recommended");
  return (
    <div className="flex flex-wrap gap-3">
      {/* Adding an address is the one modal (PRD) */}
      <Dialog>
        <DialogTrigger render={<Button variant="white" />}>Add address</DialogTrigger>
        <DialogContent>
          <DialogHeader title="Add an address" description="Sara Karimi, Erbil" />
          <Field>
            <Label htmlFor="d-street">Street and building</Label>
            <Input id="d-street" defaultValue="60 Meter Street, Building 12" />
          </Field>
          <Field>
            <Label htmlFor="d-city">City</Label>
            <Input id="d-city" defaultValue="Erbil" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <DialogClose render={<Button variant="white" />}>Cancel</DialogClose>
            <DialogClose render={<Button />}>Save address</DialogClose>
          </div>
        </DialogContent>
      </Dialog>

      <Sheet>
        <SheetTrigger render={<Button variant="white" />}>Sort (bottom sheet)</SheetTrigger>
        <SheetContent title="Sort by">
          <RadioGroup value={sort} onValueChange={(v) => setSort(v as string)} aria-label="Sort by">
            {[
              ["recommended", "Recommended"],
              ["price-asc", "Price: low to high"],
              ["price-desc", "Price: high to low"],
              ["newest", "Newest"],
              ["rating", "Best rated"],
            ].map(([v, text]) => (
              <label
                key={v}
                className="flex min-h-14 cursor-pointer items-center justify-between gap-3 border-b border-line-divider text-[15px] last:border-0"
              >
                {text}
                <Radio value={v} />
              </label>
            ))}
          </RadioGroup>
          <SheetClose render={<Button size="52" className="mt-3 w-full" />}>
            Show results
          </SheetClose>
        </SheetContent>
      </Sheet>

      <Popover>
        <PopoverTrigger render={<Button variant="white" />}>Popover</PopoverTrigger>
        <PopoverContent>
          <PopoverTitle className="text-sm font-bold">Package shipped</PopoverTitle>
          <p className="mt-1 text-[13.5px] text-text-support">
            TechHaus sent your Nova X12 Pro. Order SA-10482.
          </p>
        </PopoverContent>
      </Popover>

      <Menu>
        <MenuTrigger render={<Button variant="white" />}>Language menu</MenuTrigger>
        <MenuContent>
          <MenuItem>English</MenuItem>
          <MenuItem>فارسی</MenuItem>
          <MenuItem>العربية</MenuItem>
          <MenuItem>کوردی</MenuItem>
        </MenuContent>
      </Menu>
    </div>
  );
}
