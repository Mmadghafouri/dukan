"use client";

import { useState } from "react";
import { Button } from "@/ui/button";
import { Field, FieldCounter, FieldHint, ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Textarea } from "@/ui/textarea";

// Limits from the Become a seller frame: name 3 to 40, description 20 to 160
function check(name: string, desc: string, email: string) {
  const bad = {
    name: name.trim().length < 3,
    desc: desc.trim().length < 20,
    email: !/^\S+@\S+\.\S+$/.test(email),
  };
  const problems = [
    bad.name && "Store name: 3 to 40 characters",
    bad.desc && "Short description: at least 20 characters",
    bad.email && "Email: enter a valid address",
  ].filter((p): p is string => !!p);
  return { bad, problems };
}

export function FieldsDemo() {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [email, setEmail] = useState("sara.k@");
  const [sent, setSent] = useState(false);
  const { bad, problems } = check(name, desc, email);
  // Errors show only after the first press, then update live as the person fixes them
  const shown = sent ? problems : [];

  return (
    <div className="grid max-w-xl gap-4">
      <Field>
        <Label htmlFor="f-name">Store name</Label>
        <Input
          id="f-name"
          value={name}
          maxLength={40}
          placeholder="Hassan Mobile"
          aria-invalid={sent && bad.name}
          aria-describedby="hint-name"
          onChange={(e) => setName(e.target.value)}
        />
        <FieldHint id="hint-name">3 to 40 characters. You can change it later.</FieldHint>
      </Field>
      <Field>
        <Label htmlFor="f-desc">Short description</Label>
        <Textarea
          id="f-desc"
          value={desc}
          maxLength={160}
          placeholder="What you sell and why buyers should pick you"
          aria-invalid={sent && bad.desc}
          aria-describedby="count-desc"
          onChange={(e) => setDesc(e.target.value)}
        />
        <FieldCounter id="count-desc" value={desc} max={160} />
      </Field>
      <Field>
        <Label htmlFor="f-email">Email</Label>
        <Input
          id="f-email"
          type="email"
          value={email}
          aria-invalid={sent && bad.email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <ProblemsBox title="Fix these before sending:" problems={shown} />
      <div className="flex items-center gap-3">
        <Button onClick={() => setSent(true)}>Send request</Button>
        {sent && problems.length === 0 && (
          <span role="status" className="text-[13.5px] font-semibold text-success-text">
            Request sent
          </span>
        )}
      </div>
    </div>
  );
}
