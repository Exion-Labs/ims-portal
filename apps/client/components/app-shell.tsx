"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Boxes,
  ChevronDown,
  Cpu,
  HelpCircle,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Search,
  Settings,
  ShoppingCart,
  User,
} from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  StatusBadge,
  Switch,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  toast,
} from "@ims/ui";
import {
  isNavItemVisible,
  SETTINGS_GROUPS,
  SETTINGS_NAV,
  WORKSPACE_DOMAINS,
  type NavGroup,
} from "@/lib/constants";
import { useEntitlements } from "@/lib/entitlements";
import { useEditMode } from "@/lib/edit-mode";
import { CommandPalette } from "./command-palette";
import { HelpDrawer } from "./help-drawer";
import { NotificationBell } from "./notification-bell";

const OPEN_DOMAINS_STORAGE_KEY = "ims.sidebar.openDomains.v1";

function matchesHref(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function findActiveLeaf<T extends { href: string }>(pathname: string, items: T[]): T | undefined {
  let best: T | undefined;
  for (const item of items) {
    if (matchesHref(pathname, item.href)) {
      if (!best || item.href.length > best.href.length) {
        best = item;
      }
    }
  }
  return best;
}

function findActiveDomainId(pathname: string): string | undefined {
  for (const domain of WORKSPACE_DOMAINS) {
    if (domain.items?.length && findActiveLeaf(pathname, domain.items)) {
      return domain.id;
    }
  }
  return undefined;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { me, hasFeature, hasPermission } = useEntitlements();
  const { editMode, canUseEditMode, setEditMode, toggleEditMode } = useEditMode();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lastWorkspacePath, setLastWorkspacePath] = useState("/");
  const [openDomains, setOpenDomains] = useState<Record<string, boolean>>(() => {
    const activeId = findActiveDomainId(pathname);
    return activeId ? { [activeId]: true } : { inventory: true };
  });

  const isSettingsMode = pathname.startsWith("/settings");

  // Hydrate persisted open domains once on mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(OPEN_DOMAINS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        if (parsed && typeof parsed === "object") {
          const activeId = findActiveDomainId(window.location.pathname);
          setOpenDomains(activeId ? { ...parsed, [activeId]: true } : parsed);
        }
      }
    } catch {
      // Ignore malformed storage or restricted environments
    }
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    if (!pathname.startsWith("/settings")) {
      setLastWorkspacePath(pathname);
    }
    const activeId = findActiveDomainId(pathname);
    if (activeId) {
      setOpenDomains((prev) => {
        if (prev[activeId]) return prev;
        const next = { ...prev, [activeId]: true };
        try {
          window.localStorage.setItem(OPEN_DOMAINS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage write errors
        }
        return next;
      });
    }
  }, [pathname]);

  function toggleDomain(domainId: string) {
    setOpenDomains((prev) => {
      const next = { ...prev, [domainId]: !prev[domainId] };
      try {
        window.localStorage.setItem(OPEN_DOMAINS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }

  const userInitial = (me?.fullName || me?.email || "U").trim().charAt(0).toUpperCase();
  const tenantInitials = (() => {
    const words = (me?.tenantName ?? "IM").trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
    return (words[0] ?? "IM").slice(0, 2).toUpperCase();
  })();

  const currentBreadcrumb: {
    section?: string;
    page: string;
  } = (() => {
    if (pathname === "/") {
      return { section: "Overview", page: "Dashboard" };
    }
    if (pathname.startsWith("/settings")) {
      const settingMatch = SETTINGS_NAV.find(
        (item) =>
          matchesHref(pathname, item.href) ||
          (pathname === "/settings" && item.href === "/settings/organization")
      );
      return {
        section: "Settings",
        page: settingMatch ? settingMatch.label : "Organization",
      };
    }
    for (const domain of WORKSPACE_DOMAINS) {
      if (domain.items?.length) {
        const activeLeaf = findActiveLeaf(pathname, domain.items);
        if (activeLeaf) {
          return { section: domain.label, page: activeLeaf.label };
        }
      } else if (domain.href && domain.href !== "/" && matchesHref(pathname, domain.href)) {
        return { section: domain.section ?? domain.label, page: domain.label };
      }
    }
    return { page: pathname };
  })();

  const [loggingOut, setLoggingOut] = useState(false);
  const queryClient = useQueryClient();

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setEditMode(false);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        toast.error("Failed to sign out");
        return;
      }
      queryClient.clear();
      toast.info("Signed out");
      router.push("/login");
    } catch {
      toast.error("Failed to sign out");
    } finally {
      setLoggingOut(false);
    }
  }

  function handleToggleEditMode() {
    const next = !editMode;
    toggleEditMode();
    toast.info(next ? "Edit Mode enabled" : "View Only mode enabled", {
      description: next
        ? "Structural edits and deletions are unlocked for this tab."
        : "Structural edits are now locked.",
    });
  }

  const mobileBottomTabs = [
    { label: "Home", href: "/", icon: LayoutDashboard },
    ...(hasFeature("PARTS") ? [{ label: "Items", href: "/parts", icon: Cpu }] : []),
    ...(hasFeature("STOCK") ? [{ label: "Stock", href: "/stock", icon: Boxes }] : []),
    ...(hasFeature("SALES")
      ? [{ label: "Sales", href: "/sales", icon: Package }]
      : hasFeature("PURCHASING")
        ? [{ label: "Orders", href: "/purchasing", icon: ShoppingCart }]
        : []),
  ];

  function isTrialFeature(featureKey?: string): boolean {
    if (!featureKey) return false;
    return Boolean(
      me?.featureDetails.some((f) => f.featureKey === featureKey && f.source === "OVERRIDE_TRIAL")
    );
  }

  function renderWorkspaceNav(collapsed: boolean, onNavigate?: () => void) {
    return (
      <nav
        aria-label="Workspace Navigation"
        className={`flex-1 overflow-y-auto py-4 ${
          collapsed ? "space-y-1.5 px-2" : "space-y-1 px-3"
        }`}
      >
        {WORKSPACE_DOMAINS.map((domain) => {
          if (!isNavItemVisible(domain, hasFeature, hasPermission)) return null;

          // Case 1: Domain has child pages
          if (domain.items) {
            const visibleItems = domain.items.filter((item) =>
              isNavItemVisible(item, hasFeature, hasPermission)
            );
            if (visibleItems.length === 0) return null;

            // 1-Visible-Child Rule: render as direct 1-click link instead of a 1-item folder
            if (visibleItems.length === 1) {
              const singleItem = visibleItems[0];
              const isPlanFilteredFromMulti = domain.items.length > 1;
              const directLabel = isPlanFilteredFromMulti ? singleItem.label : domain.label;
              const DirectIcon =
                isPlanFilteredFromMulti && singleItem.icon ? singleItem.icon : domain.icon;
              const active = matchesHref(pathname, singleItem.href);
              const showTrial = isTrialFeature(singleItem.feature ?? domain.feature);

              const directLink = (
                <Link
                  key={domain.id}
                  href={singleItem.href}
                  onClick={onNavigate}
                  className={`flex h-10 items-center rounded-[8px] text-[13px] font-medium transition-colors lg:h-9 ${
                    collapsed ? "justify-center px-0" : "justify-between px-2.5"
                  } ${
                    active
                      ? "bg-accent font-semibold text-accent-foreground"
                      : "text-muted-foreground hover:bg-background hover:text-foreground"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <DirectIcon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{directLabel}</span>}
                  </span>
                  {!collapsed && showTrial && (
                    <StatusBadge label="Trial" tone="violet" showDot={false} />
                  )}
                </Link>
              );

              return collapsed ? (
                <Tooltip key={domain.id}>
                  <TooltipTrigger asChild>{directLink}</TooltipTrigger>
                  <TooltipContent side="right">{directLabel}</TooltipContent>
                </Tooltip>
              ) : (
                directLink
              );
            }

            // 2+ Visible Children: Collapsible Domain Accordion (or Flyout Menu when sidebar is collapsed)
            const DomainIcon = domain.icon;
            const activeChild = findActiveLeaf(pathname, visibleItems);
            const hasActiveChild = Boolean(activeChild);
            const isOpen = Boolean(openDomains[domain.id]);

            if (collapsed) {
              return (
                <DropdownMenu key={domain.id}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={domain.label}
                      title={domain.label}
                      className={`flex h-9 w-full items-center justify-center rounded-[8px] text-[13px] font-medium transition-colors ${
                        hasActiveChild
                          ? "bg-accent text-accent-foreground"
                          : "text-muted-foreground hover:bg-background hover:text-foreground"
                      }`}
                    >
                      <DomainIcon className="h-4 w-4 shrink-0" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    side="right"
                    align="start"
                    sideOffset={8}
                    className="w-56 rounded-[12px] p-1.5"
                  >
                    <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {domain.label}
                    </div>
                    <DropdownMenuSeparator className="my-1" />
                    {visibleItems.map((child) => {
                      const childActive = activeChild?.href === child.href;
                      const showTrial = isTrialFeature(child.feature);
                      return (
                        <DropdownMenuItem key={child.href} asChild>
                          <Link
                            href={child.href}
                            onClick={onNavigate}
                            className={`flex cursor-pointer items-center justify-between rounded-[7px] px-2.5 py-1.5 text-[13px] ${
                              childActive ? "bg-accent font-semibold text-accent-foreground" : ""
                            }`}
                          >
                            <span className="truncate">{child.label}</span>
                            {showTrial && (
                              <StatusBadge label="Trial" tone="violet" showDot={false} />
                            )}
                          </Link>
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              );
            }

            return (
              <div key={domain.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleDomain(domain.id)}
                  aria-expanded={isOpen}
                  className={`flex h-10 w-full items-center justify-between rounded-[8px] px-2.5 text-[13px] transition-colors lg:h-9 ${
                    !isOpen && hasActiveChild
                      ? "bg-accent/70 font-semibold text-accent-foreground"
                      : hasActiveChild
                        ? "font-semibold text-foreground hover:bg-background"
                        : "font-medium text-muted-foreground hover:bg-background hover:text-foreground"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <DomainIcon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{domain.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {!isOpen && hasActiveChild && (
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-primary"
                      />
                    )}
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-150 ${
                        isOpen ? "rotate-0" : "-rotate-90"
                      }`}
                    />
                  </span>
                </button>

                {isOpen && (
                  <div className="ml-[18px] space-y-0.5 border-l border-border py-0.5 pl-3">
                    {visibleItems.map((child) => {
                      const childActive = activeChild?.href === child.href;
                      const showTrial = isTrialFeature(child.feature);
                      return (
                        <Link
                          key={child.href}
                          href={child.href}
                          onClick={onNavigate}
                          className={`flex h-9 items-center justify-between rounded-[7px] px-2.5 text-[13px] transition-colors lg:h-8 ${
                            childActive
                              ? "bg-accent font-semibold text-accent-foreground"
                              : "font-medium text-muted-foreground hover:bg-background hover:text-foreground"
                          }`}
                        >
                          <span className="truncate">{child.label}</span>
                          {showTrial && (
                            <StatusBadge label="Trial" tone="violet" showDot={false} />
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          // Case 2: Standalone top-level direct page (e.g., Dashboard, Companies & Partners)
          const DirectIcon = domain.icon;
          const targetHref = domain.href ?? "/";
          const active = matchesHref(pathname, targetHref);
          const showTrial = isTrialFeature(domain.feature);

          const standaloneLink = (
            <Link
              key={domain.id}
              href={targetHref}
              onClick={onNavigate}
              className={`flex h-10 items-center rounded-[8px] text-[13px] font-medium transition-colors lg:h-9 ${
                collapsed ? "justify-center px-0" : "justify-between px-2.5"
              } ${
                active
                  ? "bg-accent font-semibold text-accent-foreground"
                  : "text-muted-foreground hover:bg-background hover:text-foreground"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <DirectIcon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{domain.label}</span>}
              </span>
              {!collapsed && showTrial && (
                <StatusBadge label="Trial" tone="violet" showDot={false} />
              )}
            </Link>
          );

          return collapsed ? (
            <Tooltip key={domain.id}>
              <TooltipTrigger asChild>{standaloneLink}</TooltipTrigger>
              <TooltipContent side="right">{domain.label}</TooltipContent>
            </Tooltip>
          ) : (
            standaloneLink
          );
        })}
      </nav>
    );
  }

  function renderSettingsNav(groups: NavGroup[], collapsed: boolean, onNavigate?: () => void) {
    return (
      <nav
        aria-label="Settings Navigation"
        className={`flex-1 overflow-y-auto py-4 ${
          collapsed ? "space-y-2 px-2" : "space-y-4 px-3"
        }`}
      >
        <div className="mb-2">
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href={lastWorkspacePath}
                  onClick={onNavigate}
                  aria-label="Back to Workspace"
                  className="flex h-9 items-center justify-center rounded-[8px] border border-border bg-background text-[13px] font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">Back to Workspace</TooltipContent>
            </Tooltip>
          ) : (
            <Link
              href={lastWorkspacePath}
              onClick={onNavigate}
              className="flex h-9 items-center gap-2 rounded-[8px] border border-border bg-background px-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-accent"
            >
              <ArrowLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>Back to Workspace</span>
            </Link>
          )}
        </div>

        {groups.map((group) => {
          const visibleItems = group.items.filter((item) =>
            isNavItemVisible(item, hasFeature, hasPermission)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.group}>
              {!collapsed ? (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.group}
                </div>
              ) : (
                <div className="my-1 border-t border-muted" />
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    matchesHref(pathname, item.href) ||
                    (pathname === "/settings" && item.href === "/settings/organization");
                  const showTrial = isTrialFeature(item.feature);

                  const linkEl = (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      className={`flex h-10 items-center rounded-[8px] text-[13px] font-medium transition-colors lg:h-9 ${
                        collapsed ? "justify-center px-0" : "justify-between px-2.5"
                      } ${
                        active
                          ? "bg-accent font-semibold text-accent-foreground"
                          : "text-muted-foreground hover:bg-background hover:text-foreground"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && showTrial && (
                        <StatusBadge label="Trial" tone="violet" showDot={false} />
                      )}
                    </Link>
                  );

                  return collapsed ? (
                    <Tooltip key={item.href}>
                      <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                      <TooltipContent side="right">{item.label}</TooltipContent>
                    </Tooltip>
                  ) : (
                    linkEl
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    );
  }

  return (
    <TooltipProvider>
      <div className="flex min-h-dvh w-full max-w-full overflow-x-clip bg-background text-foreground lg:h-dvh lg:overflow-hidden">
        {/* Desktop Left Sidebar */}
        <aside
          className={`hidden shrink-0 flex-col border-r border-border bg-card transition-all duration-200 lg:flex ${
            sidebarCollapsed ? "w-16" : "w-64"
          }`}
        >
          {/* Tenant Header */}
          <div
            className={`flex h-14 items-center border-b border-border ${
              sidebarCollapsed ? "justify-center px-2.5" : "px-4"
            }`}
          >
            <div
              className={`flex w-full items-center ${
                sidebarCollapsed ? "justify-center" : "justify-between gap-2"
              }`}
            >
              {!sidebarCollapsed && (
                <>
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-[6px] bg-primary text-[11px] font-semibold text-primary-foreground">
                    {tenantInitials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-[14px] font-semibold text-foreground">
                        {me?.tenantName ?? "Loading tenant…"}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                      <span className="truncate">{me?.tenantSlug ?? "—"}</span>
                      <span>·</span>
                      <span>{me?.baseCurrency ?? "LKR"}</span>
                    </div>
                  </div>
                </>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setSidebarCollapsed((prev) => !prev)}
                    aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  >
                    {sidebarCollapsed ? (
                      <PanelLeftOpen className="h-4 w-4" />
                    ) : (
                      <PanelLeftClose className="h-4 w-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

          {isSettingsMode
            ? renderSettingsNav(SETTINGS_GROUPS, sidebarCollapsed)
            : renderWorkspaceNav(sidebarCollapsed)}

          {/* Pinned Branding Footer */}
          <div
            className={`border-t border-border text-[12px] text-muted-foreground ${
              sidebarCollapsed ? "px-2 py-3 text-center" : "px-4 py-3"
            }`}
          >
            {sidebarCollapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex cursor-default items-center justify-center font-semibold text-foreground">
                    EL
                  </span>
                </TooltipTrigger>
                <TooltipContent side="right">Powered By Exion Labs</TooltipContent>
              </Tooltip>
            ) : (
              <div className="truncate">
                <span>Powered By </span>
                <span className="font-medium text-foreground underline underline-offset-2">
                  Exion Labs
                </span>
              </div>
            )}
          </div>
        </aside>

        {/* Mobile Slide-Out Navigation Drawer */}
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent side="left" className="w-[86vw] max-w-xs gap-0 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation Menu</SheetTitle>
            </SheetHeader>
            <div className="border-b border-border px-4 py-3.5 pr-12">
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-[14px] font-semibold text-foreground">
                  {me?.tenantName ?? "Loading tenant…"}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                <span className="truncate">{me?.tenantSlug ?? "—"}</span>
                <span>·</span>
                <span>{me?.baseCurrency ?? "LKR"}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setCmdOpen(true);
                }}
                className="mt-3 flex h-10 w-full items-center gap-2 rounded-[8px] border border-border bg-background px-3 text-[13px] text-muted-foreground hover:border-primary/50 hover:text-foreground"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>Search parts, orders, settings…</span>
              </button>
            </div>

            {isSettingsMode
              ? renderSettingsNav(SETTINGS_GROUPS, false, () => setMobileMenuOpen(false))
              : renderWorkspaceNav(false, () => setMobileMenuOpen(false))}
          </SheetContent>
        </Sheet>

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-hidden">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="shrink-0 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </Button>
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
                {currentBreadcrumb.section && (
                  <>
                    <span className="truncate text-muted-foreground">
                      {currentBreadcrumb.section}
                    </span>
                    <span className="text-muted-foreground/60">/</span>
                  </>
                )}
                <span className="truncate font-semibold text-foreground">
                  {currentBreadcrumb.page}
                </span>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setCmdOpen(true)}
                aria-label="Quick search"
                className="lg:hidden"
              >
                <Search className="h-4 w-4" />
              </Button>

              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                title="Quick jump (⌘K)"
                className="hidden h-9 w-64 items-center justify-between rounded-[8px] border border-border bg-background px-3 text-[12px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground lg:flex"
              >
                <span className="flex items-center gap-2">
                  <Search className="h-3.5 w-3.5 shrink-0" />
                  <span>Quick jump…</span>
                </span>
                <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px]">
                  ⌘K
                </kbd>
              </button>

              <NotificationBell />

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setHelpOpen(true)}
                    aria-label="Page Help"
                  >
                    <HelpCircle className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Help for this page</TooltipContent>
              </Tooltip>

              {canUseEditMode && (
                <span
                  title={
                    editMode
                      ? "Edit Mode is enabled — toggle in your profile menu"
                      : "View Only — toggle Edit Mode in your profile menu"
                  }
                  className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium sm:px-3 ${
                    editMode
                      ? "border-[var(--status-warning-fg)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]"
                      : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  {editMode ? (
                    <>
                      <Pencil className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Edit Mode ON</span>
                      <span className="sm:hidden">Edit</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">View Only</span>
                      <span className="sm:hidden">View</span>
                    </>
                  )}
                </span>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center gap-2 rounded-[10px] px-1.5 py-1.5 transition-colors hover:bg-background sm:gap-2.5 sm:px-2.5"
                  >
                    <div className="hidden min-w-0 text-right sm:block">
                      <div className="truncate text-[13px] font-semibold text-foreground">
                        {me?.fullName ?? "User"}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {me?.tenantName ?? me?.email ?? ""}
                      </div>
                    </div>
                    <Avatar>
                      <AvatarFallback>{userInitial}</AvatarFallback>
                    </Avatar>
                    <ChevronDown className="hidden h-4 w-4 text-muted-foreground sm:block" />
                  </button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-72 rounded-[14px] p-2">
                  {/* Profile Header */}
                  <div className="flex items-center gap-3 px-2.5 py-2">
                    <Avatar className="size-10">
                      <AvatarFallback className="text-[14px]">{userInitial}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold text-foreground">
                        {me?.fullName ?? "User"}
                      </div>
                      <div className="truncate text-[12px] text-muted-foreground">
                        {me?.email ?? ""}
                      </div>
                    </div>
                    {canUseEditMode && (
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          Edit
                        </span>
                        <Switch
                          checked={editMode}
                          onCheckedChange={handleToggleEditMode}
                          aria-label="Toggle Edit Mode"
                          className="data-[state=checked]:bg-[var(--status-warning-fg)]"
                        />
                      </div>
                    )}
                  </div>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem asChild>
                    <Link href="/settings/users">
                      <User className="text-muted-foreground" />
                      <span>Personal information</span>
                    </Link>
                  </DropdownMenuItem>

                  {hasPermission("ADMIN:VIEW") && (
                    <DropdownMenuItem asChild>
                      <Link href="/settings/organization">
                        <Settings className="text-muted-foreground" />
                        <span>Tenant Settings</span>
                      </Link>
                    </DropdownMenuItem>
                  )}

                  <DropdownMenuSeparator />

                  <DropdownMenuItem variant="destructive" onSelect={handleLogout}>
                    <LogOut />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <main className="min-w-0 flex-1 p-3 pb-24 sm:p-6 lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:pb-6">{children}</main>
        </div>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile Navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-flow-col auto-cols-fr border-t border-border bg-card/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {mobileBottomTabs.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              mobileMenuOpen ? "text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Menu className="h-4 w-4" />
            <span>More</span>
          </button>
        </nav>

        <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
        <HelpDrawer open={helpOpen} onOpenChange={setHelpOpen} />
      </div>
    </TooltipProvider>
  );
}
