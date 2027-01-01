"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Boxes,
  ChevronRight,
  ChevronsUpDown,
  Cpu,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PencilLine,
  Search,
  Settings,
  ShoppingCart,
  Sun,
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
  SIDEBAR_GROUPS,
  type NavGroup,
} from "@/lib/constants";
import { notifyAuthSignedOut } from "@ims/api-client";
import { useEntitlements } from "@/lib/entitlements";
import { useEditMode } from "@/lib/edit-mode";
import { MaintenanceBanner } from "@/components/maintenance-banner";
import { useCurrentRecordTitle } from "@/lib/record-title";
import { toggleColorMode, useTheme } from "@/lib/theme";
import { clearListStates, markReturningTo } from "@/lib/list-return-state";
import { ListLink, useReturnTo } from "./back-to-list-link";
import { CommandPalette } from "./command-palette";
import { HelpDrawer } from "./help-drawer";
import { NotificationBell } from "./notification-bell";

const WORKSPACE_NAV = SIDEBAR_GROUPS.flatMap((group) => group.items);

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

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { me, hasFeature, hasPermission } = useEntitlements();
  const { editMode, canUseEditMode, setEditMode, toggleEditMode } = useEditMode();
  const { resolvedMode } = useTheme();
  const ModeIcon = resolvedMode === "dark" ? Sun : Moon;
  const modeLabel = resolvedMode === "dark" ? "Switch to light mode" : "Switch to dark mode";
  const [cmdOpen, setCmdOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lastWorkspacePath, setLastWorkspacePath] = useState("/");
  const [searchShortcut, setSearchShortcut] = useState("Ctrl K");
  const recordTitle = useCurrentRecordTitle();
  const returnTo = useReturnTo();

  const isSettingsMode = pathname.startsWith("/settings");

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setSearchShortcut("⌘ K");
  }, []);

  // Browser Back and Forward restore the scroll position of a list. Other links open it at the top.
  useEffect(() => {
    const onPopState = () => markReturningTo(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    if (!pathname.startsWith("/settings")) {
      setLastWorkspacePath(pathname);
    }
  }, [pathname]);

  const userInitial = (me?.fullName || me?.email || "U").trim().charAt(0).toUpperCase();
  const tenantInitials = (() => {
    const words = (me?.tenantName ?? "IM").trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
    return (words[0] ?? "IM").slice(0, 2).toUpperCase();
  })();

  const activeItem = isSettingsMode
    ? findActiveLeaf(pathname === "/settings" ? "/settings/organization" : pathname, SETTINGS_NAV)
    : findActiveLeaf(pathname, WORKSPACE_NAV);
  const activeHref = activeItem?.href;
  const currentPage = (() => {
    if (matchesHref(pathname, "/help")) {
      return { label: "User Guide", href: "/help", isRecord: false };
    }
    if (!activeItem) return { label: pathname, href: pathname, isRecord: false };
    return {
      label: activeItem.label,
      href: activeItem.href,
      isRecord: !isSettingsMode && pathname !== activeItem.href,
    };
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
      notifyAuthSignedOut();
      queryClient.clear();
      clearListStates();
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

  function renderNavLink(
    item: { label: string; href: string; icon: React.ComponentType<{ className?: string }>; feature?: string },
    active: boolean,
    collapsed: boolean,
    onNavigate?: () => void
  ) {
    const Icon = item.icon;
    const link = (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={`flex h-11 items-center rounded-[8px] text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring lg:h-[34px] ${
          collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
        } ${
          active
            ? "bg-accent font-semibold text-accent-foreground"
            : "font-medium text-foreground hover:bg-background active:bg-muted"
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
        {!collapsed && isTrialFeature(item.feature) && (
          <StatusBadge label="Trial" tone="violet" showDot={false} />
        )}
      </Link>
    );

    return collapsed ? (
      <Tooltip key={item.href}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    ) : (
      link
    );
  }

  function renderNavGroups(groups: NavGroup[], collapsed: boolean, onNavigate?: () => void) {
    return groups.map((group) => {
      const items = group.items.filter((item) => isNavItemVisible(item, hasFeature, hasPermission));
      if (items.length === 0) return null;
      const links = items.map((item) =>
        renderNavLink(item, item.href === activeHref, collapsed, onNavigate)
      );
      if (!group.group) return <div key="top">{links}</div>;
      return (
        <div
          key={group.group}
          role="group"
          aria-label={group.group}
          className={collapsed ? "mt-2 border-t border-border pt-2" : "mt-3.5"}
        >
          {!collapsed && (
            <div className="px-2.5 pb-1 text-[12px] font-medium leading-4 text-muted-foreground">
              {group.group}
            </div>
          )}
          {links}
        </div>
      );
    });
  }

  function renderNav(collapsed: boolean, onNavigate?: () => void) {
    return (
      <>
        {isSettingsMode &&
          renderNavLink(
            { label: "Back to Workspace", href: lastWorkspacePath, icon: ArrowLeft },
            false,
            collapsed,
            onNavigate
          )}
        {renderNavGroups(isSettingsMode ? SETTINGS_GROUPS : SIDEBAR_GROUPS, collapsed, onNavigate)}
      </>
    );
  }

  function renderAccountMenu(trigger: React.ReactNode, side: "top" | "bottom") {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent
          side={side}
          align={side === "top" ? "start" : "end"}
          className="w-64 rounded-[12px] p-1.5"
        >
          <div className="px-2.5 py-2">
            <div className="truncate text-[13px] font-semibold text-foreground">
              {me?.fullName ?? "User"}
            </div>
            <div className="truncate text-[12px] text-muted-foreground">{me?.email ?? ""}</div>
          </div>

          <DropdownMenuSeparator />

          <DropdownMenuItem asChild>
            <Link href="/settings/users">
              <User className="text-muted-foreground" />
              <span>Personal information</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/settings/appearance">
              <Palette className="text-muted-foreground" />
              <span>Appearance</span>
            </Link>
          </DropdownMenuItem>

          {side === "bottom" && (
            <>
              <DropdownMenuItem onSelect={toggleColorMode}>
                <ModeIcon className="text-muted-foreground" />
                <span>{modeLabel}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setHelpOpen(true)}>
                <HelpCircle className="text-muted-foreground" />
                <span>Help for this page</span>
              </DropdownMenuItem>
            </>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem variant="destructive" onSelect={handleLogout}>
            <LogOut />
            <span>Log out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const settingsLink = {
    label: "Settings",
    href:
      SETTINGS_NAV.find((item) => isNavItemVisible(item, hasFeature, hasPermission))?.href ??
      "/settings/appearance",
    icon: Settings,
  };
  const collapseLabel = sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar";
  const CollapseIcon = sidebarCollapsed ? PanelLeftOpen : PanelLeftClose;
  const editLabel = editMode ? "Turn off Edit Mode" : "Turn on Edit Mode";
  const isBottomTabActive = (href: string) =>
    href === "/" ? pathname === "/" : matchesHref(pathname, href);
  const onBottomTab = mobileBottomTabs.some((tab) => isBottomTabActive(tab.href));

  return (
    <TooltipProvider>
      <div className="flex min-h-dvh w-full max-w-full overflow-x-clip bg-background text-foreground lg:h-dvh lg:overflow-hidden">
        {/* Desktop sidebar */}
        <aside
          className={`ims-sidebar hidden shrink-0 flex-col border-r border-border bg-card lg:flex ${
            sidebarCollapsed ? "w-[60px]" : "w-60"
          }`}
        >
          <div
            className={`flex h-14 shrink-0 items-center gap-2.5 ${
              sidebarCollapsed ? "justify-center" : "px-3.5"
            }`}
          >
            <div
              title={sidebarCollapsed ? (me?.tenantName ?? undefined) : undefined}
              className="flex size-[30px] shrink-0 items-center justify-center rounded-[7px] bg-accent text-[12px] font-semibold text-accent-foreground"
            >
              {tenantInitials}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold leading-[18px] text-foreground">
                  {me?.tenantName ?? "Loading tenant…"}
                </div>
                <div className="text-[12px] leading-4 text-muted-foreground">
                  {me?.baseCurrency ?? "LKR"}
                </div>
              </div>
            )}
          </div>

          <div className="px-2.5 pt-0.5 pb-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Search"
              title={`Search (${searchShortcut})`}
              className={`flex h-9 w-full items-center gap-2 rounded-[8px] border border-border bg-background text-[13px] text-muted-foreground outline-none transition-colors hover:border-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring ${
                sidebarCollapsed ? "justify-center" : "pr-2 pl-2.5"
              }`}
            >
              <Search className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left">Search</span>
                  <kbd className="rounded-[4px] border border-border px-1.5 font-sans text-[11px] font-medium leading-[18px]">
                    {searchShortcut}
                  </kbd>
                </>
              )}
            </button>
          </div>

          <nav
            aria-label={isSettingsMode ? "Settings Navigation" : "Workspace Navigation"}
            className="min-h-0 flex-1 overflow-y-auto px-2.5 pt-1 pb-3 [scrollbar-color:var(--muted)_transparent] [scrollbar-width:thin]"
          >
            {renderNav(sidebarCollapsed)}
          </nav>

          <div className="shrink-0 border-t border-border px-2.5 py-2">
            {renderNavLink(settingsLink, false, sidebarCollapsed)}
            {renderAccountMenu(
              <button
                type="button"
                aria-label="Account menu"
                className={`mt-0.5 flex w-full items-center gap-2.5 rounded-[8px] py-1.5 text-left outline-none transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-ring ${
                  sidebarCollapsed ? "justify-center" : "px-2"
                }`}
              >
                <Avatar className="size-[30px]">
                  <AvatarFallback className="bg-muted text-foreground">{userInitial}</AvatarFallback>
                </Avatar>
                {!sidebarCollapsed && (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold leading-[17px] text-foreground">
                        {me?.fullName ?? "User"}
                      </span>
                      <span className="block truncate text-[12px] leading-4 text-muted-foreground">
                        {me?.email ?? ""}
                      </span>
                    </span>
                    <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </>
                )}
              </button>,
              "top"
            )}
          </div>
        </aside>

        {/* Mobile page list */}
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent side="bottom" aria-describedby={undefined} className="ims-sidebar gap-0 px-3 pt-2 sm:px-3">
            <SheetHeader className="h-11 shrink-0 justify-center border-b-0 px-2.5 pb-0">
              <SheetTitle className="text-[15px]">{isSettingsMode ? "Settings" : "All pages"}</SheetTitle>
            </SheetHeader>
            <nav aria-label={isSettingsMode ? "Settings Navigation" : "Workspace Navigation"}>
              {renderNav(false, () => setMobileMenuOpen(false))}
              {!isSettingsMode && (
                <div className="mt-2 border-t border-border pt-2">
                  {renderNavLink(settingsLink, false, false, () => setMobileMenuOpen(false))}
                </div>
              )}
            </nav>
          </SheetContent>
        </Sheet>

        {/* Main content area */}
        <div className="flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-hidden">
          <MaintenanceBanner />
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card pr-1.5 pl-3 lg:pr-5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSidebarCollapsed((prev) => !prev)}
                  aria-label={collapseLabel}
                  className="hidden text-muted-foreground lg:inline-flex"
                >
                  <CollapseIcon className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{collapseLabel}</TooltipContent>
            </Tooltip>

            <div className="flex min-w-0 flex-1 items-center lg:pl-1">
              {currentPage.isRecord ? (
                <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2">
                  <ListLink
                    href={returnTo?.href ?? currentPage.href}
                    aria-label={returnTo?.label ?? currentPage.label}
                    className="-ml-3 inline-flex size-11 shrink-0 items-center justify-center rounded-[8px] text-muted-foreground lg:hidden"
                  >
                    <ArrowLeft className="h-[18px] w-[18px]" />
                  </ListLink>
                  <ListLink
                    href={currentPage.href}
                    className="hidden shrink-0 rounded-[4px] text-[13px] text-muted-foreground underline-offset-[3px] hover:text-primary hover:underline lg:inline"
                  >
                    {currentPage.label}
                  </ListLink>
                  <ChevronRight aria-hidden="true" className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground lg:block" />
                  <span
                    aria-current="page"
                    className="truncate text-[17px] font-semibold leading-6 tracking-[-0.01em] lg:text-[18px]"
                  >
                    {recordTitle ?? "Details"}
                  </span>
                </nav>
              ) : (
                <h1 className="truncate text-[17px] font-semibold leading-6 tracking-[-0.01em] lg:text-[18px]">
                  {currentPage.label}
                </h1>
              )}
            </div>

            <div className="flex shrink-0 items-center lg:gap-1">
              {canUseEditMode && (
                <>
                  <label
                    title="Unlock structural edits and deletions in this tab"
                    className={`mr-1.5 hidden h-[34px] cursor-pointer items-center gap-2 rounded-[8px] px-2.5 text-[13px] whitespace-nowrap transition-colors lg:flex ${
                      editMode
                        ? "bg-[var(--status-warning-bg)] font-semibold text-[var(--status-warning-fg)]"
                        : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <span>Edit Mode</span>
                    <Switch
                      checked={editMode}
                      onCheckedChange={handleToggleEditMode}
                      aria-label="Edit Mode"
                      className="data-[state=checked]:bg-[var(--status-warning-fg)] data-[state=unchecked]:bg-input"
                    />
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleToggleEditMode}
                    aria-label={editLabel}
                    className={`size-11 lg:hidden ${
                      editMode
                        ? "bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] hover:bg-[var(--status-warning-bg)] hover:text-[var(--status-warning-fg)]"
                        : "text-muted-foreground"
                    }`}
                  >
                    <PencilLine className="h-4 w-4" />
                  </Button>
                </>
              )}

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setCmdOpen(true)}
                aria-label="Quick search"
                className="size-11 text-muted-foreground lg:hidden"
              >
                <Search className="h-4 w-4" />
              </Button>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={toggleColorMode}
                    aria-label={modeLabel}
                    className="hidden text-muted-foreground lg:inline-flex"
                  >
                    <ModeIcon className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{modeLabel}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setHelpOpen(true)}
                    aria-label="Page Help"
                    className="hidden text-muted-foreground lg:inline-flex"
                  >
                    <HelpCircle className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Help for this page</TooltipContent>
              </Tooltip>

              <NotificationBell />

              {renderAccountMenu(
                <button
                  type="button"
                  aria-label="Account menu"
                  className="inline-flex size-11 items-center justify-center rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
                >
                  <Avatar className="size-[30px]">
                    <AvatarFallback>{userInitial}</AvatarFallback>
                  </Avatar>
                </button>,
                "bottom"
              )}
            </div>

            {/* Safety stripe: structural edits and deletions are unlocked */}
            {editMode && (
              <div
                aria-hidden="true"
                data-testid="edit-mode-stripe"
                className="pointer-events-none absolute inset-x-0 -bottom-px h-[5px] bg-[repeating-linear-gradient(-45deg,#FFCB05_0_9px,#15181B_9px_18px)]"
              />
            )}
          </header>

          <main className="min-w-0 flex-1 p-3 pb-24 sm:p-5 sm:pb-24 lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:pb-5">
            {children}
          </main>
        </div>

        {/* Mobile bottom navigation */}
        <nav
          aria-label="Mobile Navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-flow-col auto-cols-fr border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {mobileBottomTabs.map((tab) => {
            const Icon = tab.icon;
            const active = isBottomTabActive(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-[60px] flex-col items-center justify-center gap-[3px] text-[12px] leading-[14px] transition-colors ${
                  active
                    ? "font-semibold text-primary"
                    : "font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={mobileMenuOpen}
            className={`flex h-[60px] flex-col items-center justify-center gap-[3px] text-[12px] leading-[14px] transition-colors ${
              !onBottomTab
                ? "font-semibold text-primary"
                : "font-medium text-muted-foreground hover:text-foreground"
            }`}
          >
            <Menu className="h-5 w-5" />
            <span>More</span>
          </button>
        </nav>

        <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
        <HelpDrawer open={helpOpen} onOpenChange={setHelpOpen} />
      </div>
    </TooltipProvider>
  );
}
