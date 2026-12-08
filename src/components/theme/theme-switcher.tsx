"use client";

import { useTheme } from "./theme-provider";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { Moon, Sun, Monitor } from "lucide-react";

const options = [
  { value: "system" as const, label: "System", icon: Monitor },
  { value: "light" as const, label: "Light", icon: Sun },
  { value: "dark" as const, label: "Dark", icon: Moon },
];

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  const current = options.find((o) => o.value === theme) ?? options[0];
  const Icon = current.icon;

  return (
    <Dropdown
      align="right"
      trigger={({ toggle }) => (
        <Button variant="ghost" size="sm" onClick={toggle} aria-label="Change theme">
          <Icon className="h-4 w-4" />
          <span className="ml-2">{current.label}</span>
        </Button>
      )}
    >
      {(close) => (
        <>
          {options.map(({ value, label, icon: OptIcon }) => (
            <DropdownItem
              key={value}
              onClick={() => {
                setTheme(value);
                close();
              }}
              aria-current={theme === value}
            >
              <OptIcon className="h-4 w-4 mr-2" />
              {label}
            </DropdownItem>
          ))}
        </>
      )}
    </Dropdown>
  );
}
