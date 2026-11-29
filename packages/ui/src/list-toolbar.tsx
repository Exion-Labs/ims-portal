"use client";

import React from "react";
import { Menu, Plus, Search } from "lucide-react";
import { Button } from "./components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./components/ui/dropdown-menu";
import { Input } from "./components/ui/input";

export interface ListToolbarMenuItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
}

export interface ListToolbarProps {
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  debounceMs?: number;
  filters?: React.ReactNode;
  menuItems?: ListToolbarMenuItem[];
  secondaryAction?: React.ReactNode;
  mobileTopAction?: React.ReactNode;
  primaryAction?: {
    label: string;
    onClick: () => void;
    icon?: React.ReactNode;
  };
  hideActionsOnMobile?: boolean;
  showMobileFab?: boolean;
}

export function MobileFab({
  label,
  onClick,
  icon,
}: {
  label: string;
  onClick: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:bg-primary/90 active:scale-95 lg:hidden"
    >
      {icon ?? <Plus className="h-6 w-6" />}
    </button>
  );
}

/**
 * Shared list-page toolbar with search input, inline filters, overflow menu, right-aligned primary action, and optional mobile FAB.
 */
export function ListToolbar({
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Search…",
  debounceMs = 250,
  filters,
  menuItems = [],
  secondaryAction,
  mobileTopAction,
  primaryAction,
  hideActionsOnMobile = false,
  showMobileFab = hideActionsOnMobile,
}: ListToolbarProps) {
  const [localQuery, setLocalQuery] = React.useState(searchQuery ?? "");
  const onSearchChangeRef = React.useRef(onSearchChange);
  onSearchChangeRef.current = onSearchChange;

  React.useEffect(() => {
    setLocalQuery(searchQuery ?? "");
  }, [searchQuery]);

  React.useEffect(() => {
    if (!onSearchChangeRef.current) return;
    if (localQuery === (searchQuery ?? "")) return;
    if (debounceMs <= 0) {
      onSearchChangeRef.current(localQuery);
      return;
    }
    const timer = window.setTimeout(() => {
      onSearchChangeRef.current?.(localQuery);
    }, debounceMs);
    return () => window.clearTimeout(timer);
  }, [localQuery, searchQuery, debounceMs]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-border bg-card p-3">
        {mobileTopAction && (
          <div className="flex w-full justify-end lg:hidden">{mobileTopAction}</div>
        )}
        {onSearchChange !== undefined && (
          <div className="relative min-w-[140px] flex-1 basis-full sm:basis-44">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground sm:top-2.5" />
            <Input
              type="text"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="bg-background pl-9 focus-visible:bg-card"
            />
          </div>
        )}

        {filters && (
          <div className="w-full overflow-x-auto sm:w-auto sm:overflow-visible">
            {filters}
          </div>
        )}

        {(menuItems.length > 0 || secondaryAction || primaryAction) && (
          <div
            className={`ml-auto shrink-0 flex-wrap items-center gap-2 ${
              hideActionsOnMobile ? "hidden lg:flex" : "flex"
            }`}
          >
            {menuItems.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="More actions"
                    title="Actions"
                  >
                    <Menu className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {menuItems.map((item) =>
                    item.href ? (
                      <DropdownMenuItem key={item.key} asChild disabled={item.disabled}>
                        <a href={item.href}>
                          {item.icon}
                          <span>{item.label}</span>
                        </a>
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem
                        key={item.key}
                        disabled={item.disabled}
                        onSelect={() => item.onClick?.()}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </DropdownMenuItem>
                    )
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {secondaryAction}

            {primaryAction && (
              <Button type="button" onClick={primaryAction.onClick}>
                {primaryAction.icon ?? <Plus className="h-4 w-4" />}
                <span>{primaryAction.label}</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {showMobileFab && primaryAction && (
        <MobileFab
          label={primaryAction.label}
          onClick={primaryAction.onClick}
          icon={primaryAction.icon}
        />
      )}
    </>
  );
}
