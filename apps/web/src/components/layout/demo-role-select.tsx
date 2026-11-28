"use client";

import { Badge } from "@/components/ui/badge";
import { DEMO_ROLES, useDemoRole } from "@/lib/demo-role";

export function DemoRoleSelect({ className }: { className?: string }) {
  const { role, setRole, label } = useDemoRole();

  return (
    <div className={`flex items-center gap-2 ${className ?? ""}`}>
      <Badge variant="outline" className="hidden sm:inline-flex">
        Mode demo
      </Badge>
      <label className="sr-only" htmlFor="demo-role">
        Pilih role demo
      </label>
      <select
        id="demo-role"
        value={role}
        onChange={(event) => setRole(event.target.value as typeof role)}
        className="h-8 rounded-md border border-input bg-background px-2 text-sm"
        title={`Role demo aktif: ${label}`}
      >
        {DEMO_ROLES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    </div>
  );
}
