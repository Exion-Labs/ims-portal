"use client";

import React, { useMemo, useState } from "react";
import { ArrowRightLeft, ChevronDown, ChevronRight, Edit3, FolderPlus, Search, Trash2 } from "lucide-react";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Checkbox } from "./components/ui/checkbox";
import { Input } from "./components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "./components/ui/sheet";
import { cn } from "./utils";

export interface TreeExplorerNode {
  id: string;
  name: string;
  pathString: string;
  depth: number;
  count: number;
  badge?: string;
  description?: string | null;
  icon?: React.ReactNode;
}

const DEPTH_PADDING = [
  "pl-0",
  "pl-3.5",
  "pl-7",
  "pl-10",
  "pl-14",
  "pl-[70px]",
  "pl-[84px]",
];

/**
 * Shared split-pane hierarchical tree sidebar + mobile bottom-sheet picker.
 */
export function TreeExplorerPane<T extends TreeExplorerNode>({
  title,
  subtitle,
  allLabel,
  allIcon,
  allCount,
  nodes,
  selectedId,
  onSelect,
  includeSubtree,
  includeSubtreeLabel,
  onToggleIncludeSubtree,
  canEdit = false,
  canCreate = false,
  onCreate,
  onEdit,
  onMove,
  onDelete,
  editLabel = "Edit",
  footerHint,
  mobileRightActions,
  mobileTriggerIcon,
}: {
  title: string;
  subtitle: string;
  allLabel: string;
  allIcon: React.ReactNode;
  allCount: number | string;
  nodes: T[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  includeSubtree: boolean;
  includeSubtreeLabel: string;
  onToggleIncludeSubtree: (checked: boolean) => void;
  canEdit?: boolean;
  canCreate?: boolean;
  onCreate?: () => void;
  onEdit?: (node: T) => void;
  onMove?: (node: T) => void;
  onDelete?: (node: T) => void;
  editLabel?: string;
  footerHint?: React.ReactNode;
  mobileRightActions?: React.ReactNode;
  mobileTriggerIcon: React.ReactNode;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [treeFilter, setTreeFilter] = useState("");
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;

  const hasChildrenMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (let i = 0; i < nodes.length - 1; i++) {
      if (nodes[i + 1].depth > nodes[i].depth) {
        map[nodes[i].id] = true;
      }
    }
    return map;
  }, [nodes]);

  const visibleNodes = useMemo(() => {
    const q = treeFilter.trim().toLowerCase();
    if (q) {
      return nodes.filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          n.pathString.toLowerCase().includes(q)
      );
    }
    const result: T[] = [];
    let skipDepth: number | null = null;
    for (const node of nodes) {
      if (skipDepth !== null) {
        if (node.depth > skipDepth) {
          continue;
        }
        skipDepth = null;
      }
      result.push(node);
      if (collapsedIds[node.id]) {
        skipDepth = node.depth;
      }
    }
    return result;
  }, [nodes, treeFilter, collapsedIds]);

  function toggleCollapse(id: string) {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function renderTreeBody(onSelectDone?: () => void) {
    return (
      <>
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <div className="text-[14px] font-semibold text-foreground">{title}</div>
            <div className="text-[11px] text-muted-foreground">{subtitle}</div>
          </div>
          {canCreate && canEdit && onCreate && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onSelectDone?.();
                onCreate();
              }}
              title={`New ${title}`}
            >
              <FolderPlus className="h-3.5 w-3.5 text-primary" />
              <span>New</span>
            </Button>
          )}
        </div>

        <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12px] text-muted-foreground">
          <Checkbox
            checked={includeSubtree}
            onCheckedChange={(v) => onToggleIncludeSubtree(Boolean(v))}
          />
          <span>{includeSubtreeLabel}</span>
        </label>

        {nodes.length > 8 && (
          <div className="relative mt-2.5">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="search"
              value={treeFilter}
              onChange={(e) => setTreeFilter(e.target.value)}
              placeholder={`Filter ${title.toLowerCase()}…`}
              className="h-8 bg-background pl-8 text-[12px]"
            />
          </div>
        )}

        <div className="mt-3 max-h-[50dvh] space-y-0.5 overflow-y-auto lg:max-h-[500px]">
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              onSelectDone?.();
            }}
            className={cn(
              "flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium lg:py-1.5",
              selectedId === null
                ? "bg-[var(--brand-tint)] text-[var(--brand-primary)]"
                : "text-foreground hover:bg-muted/50"
            )}
          >
            <span className="flex items-center gap-2">
              {allIcon}
              <span>{allLabel}</span>
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">{allCount}</span>
          </button>

          {visibleNodes.map((node) => {
            const active = selectedId === node.id;
            const depthPadding = treeFilter.trim() ? "pl-0" : DEPTH_PADDING[Math.min(node.depth, 6)];
            const hasChildren = Boolean(hasChildrenMap[node.id]) && !treeFilter.trim();
            const isCollapsed = Boolean(collapsedIds[node.id]);
            return (
              <div
                key={node.id}
                className={cn(
                  "group flex items-center justify-between rounded-[8px] pr-1 hover:bg-muted/40",
                  depthPadding
                )}
              >
                {hasChildren ? (
                  <button
                    type="button"
                    aria-label={isCollapsed ? `Expand ${node.name}` : `Collapse ${node.name}`}
                    onClick={() => toggleCollapse(node.id)}
                    className="flex h-6 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                ) : (
                  <span className="w-5 shrink-0" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSelect(node.id);
                    onSelectDone?.();
                  }}
                  className={cn(
                    "flex min-w-0 flex-1 items-center justify-between rounded-[8px] px-1 py-2 text-left text-[13px] lg:py-1.5",
                    active
                      ? "bg-[var(--brand-tint)] font-semibold text-[var(--brand-primary)]"
                      : "text-foreground"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    {node.icon}
                    <span className="truncate">{node.name}</span>
                    {node.badge && (
                      <span className="rounded bg-muted px-1 font-mono text-[10px] text-muted-foreground">
                        {node.badge}
                      </span>
                    )}
                  </span>
                  <span className="ml-1 font-mono text-[11px] text-muted-foreground">
                    {node.count}
                  </span>
                </button>

                {canEdit && (onEdit || onMove || onDelete) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Edit ${node.name}`}
                        title={`Edit ${node.name}`}
                        className="ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-muted hover:text-primary"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      {onEdit && (
                        <DropdownMenuItem
                          onSelect={() => {
                            onSelectDone?.();
                            onEdit(node);
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>{editLabel}</span>
                        </DropdownMenuItem>
                      )}
                      {onMove && (
                        <DropdownMenuItem
                          onSelect={() => {
                            onSelectDone?.();
                            onMove(node);
                          }}
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                          <span>Move</span>
                        </DropdownMenuItem>
                      )}
                      {onDelete && (
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => {
                            onSelectDone?.();
                            onDelete(node);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            );
          })}
        </div>

        {selectedNode && (
          <div className="mt-4 space-y-2 border-t border-border pt-3">
            <div className="text-[12px] font-medium text-foreground">
              {selectedNode.pathString}
            </div>
            {selectedNode.description && (
              <div className="text-[11px] text-muted-foreground">{selectedNode.description}</div>
            )}
            {canEdit ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {onEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      onSelectDone?.();
                      onEdit(selectedNode);
                    }}
                  >
                    <Edit3 className="h-3 w-3" />
                    <span>{editLabel}</span>
                  </Button>
                )}
                {onMove && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      onSelectDone?.();
                      onMove(selectedNode);
                    }}
                  >
                    <ArrowRightLeft className="h-3 w-3" />
                    <span>Move</span>
                  </Button>
                )}
                {onDelete && (
                  <Button
                    type="button"
                    variant="destructive-outline"
                    size="xs"
                    onClick={() => {
                      onSelectDone?.();
                      onDelete(selectedNode);
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Delete</span>
                  </Button>
                )}
              </div>
            ) : (
              footerHint
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div className="flex items-center gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[10px] border border-border bg-card px-3 py-2.5 text-left text-[13px] font-medium text-foreground hover:border-primary"
        >
          <span className="flex min-w-0 items-center gap-2">
            {mobileTriggerIcon}
            <span className="truncate">{selectedNode ? selectedNode.pathString : allLabel}</span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>

        {mobileRightActions}

        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="bottom" showCloseButton={false}>
            <SheetHeader className="sr-only">
              <SheetTitle>Select {title}</SheetTitle>
            </SheetHeader>
            {renderTreeBody(() => setSheetOpen(false))}
          </SheetContent>
        </Sheet>
      </div>

      <Card className="hidden p-3 lg:block">{renderTreeBody()}</Card>
    </>
  );
}
