/**
 * Immutable helpers for the Blog block tree (top-level blocks; layout blocks have `children`, one level deep).
 * All operations address blocks by id so the editor, Layers panel and canvas stay in sync.
 */
import { LAYOUT_BLOCK_TYPES, MAX_CHILD_BLOCKS } from "@/lib/cms/blogs/blocks";

export type TreeBlock = { id: string; type: string; content: Record<string, unknown>; style: Record<string, unknown>; responsive: Record<string, unknown>; visible: boolean; children?: TreeBlock[] };
export type Located = { block: TreeBlock; parentId: string | null; index: number; siblings: TreeBlock[] };

export function locate(blocks: TreeBlock[], id: string | null, parentId: string | null = null): Located | null {
  if (!id) return null;
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    if (block.id === id) return { block, parentId, index, siblings: blocks };
    if (block.children?.length) { const found = locate(block.children, id, block.id); if (found) return found; }
  }
  return null;
}

function mapSiblings(blocks: TreeBlock[], parentId: string | null, fn: (siblings: TreeBlock[]) => TreeBlock[]): TreeBlock[] {
  if (parentId === null) return fn(blocks);
  return blocks.map((block) => block.id === parentId ? { ...block, children: fn(block.children ?? []) } : block.children?.length ? { ...block, children: mapSiblings(block.children, parentId, fn) } : block);
}

export function updateBlock(blocks: TreeBlock[], id: string, change: (block: TreeBlock) => TreeBlock): TreeBlock[] {
  return blocks.map((block) => block.id === id ? change(block) : block.children?.length ? { ...block, children: updateBlock(block.children, id, change) } : block);
}

export function removeBlock(blocks: TreeBlock[], id: string): TreeBlock[] {
  return blocks.filter((block) => block.id !== id).map((block) => block.children?.length ? { ...block, children: removeBlock(block.children, id) } : block);
}

/** Fresh ids for a block and its children (duplicates and templates never share ids). */
export function cloneWithNewIds(block: TreeBlock): TreeBlock {
  const copy = structuredClone(block);
  return { ...copy, id: crypto.randomUUID(), ...(copy.children ? { children: copy.children.map(cloneWithNewIds) } : {}) };
}

/**
 * Inserts `block` after `afterId` (same parent), or as the last child when `intoId` is a layout block, or at the
 * end. Layout blocks are never nested and a container holds at most MAX_CHILD_BLOCKS children.
 */
export function insertBlock(blocks: TreeBlock[], block: TreeBlock, target: { afterId?: string | null; intoId?: string | null; atStart?: boolean }): TreeBlock[] {
  const into = target.intoId ? locate(blocks, target.intoId) : null;
  if (into && LAYOUT_BLOCK_TYPES.has(into.block.type) && !LAYOUT_BLOCK_TYPES.has(block.type) && (into.block.children?.length ?? 0) < MAX_CHILD_BLOCKS) {
    return updateBlock(blocks, into.block.id, (parent) => ({ ...parent, children: [...(parent.children ?? []), block] }));
  }
  const after = locate(blocks, target.afterId ?? null);
  if (after && !(after.parentId && (LAYOUT_BLOCK_TYPES.has(block.type) || after.siblings.length >= MAX_CHILD_BLOCKS))) {
    return mapSiblings(blocks, after.parentId, (siblings) => [...siblings.slice(0, after.index + 1), block, ...siblings.slice(after.index + 1)]);
  }
  if (after?.parentId) { // a layout block cannot go inside a container: place it after the container
    const parent = locate(blocks, after.parentId);
    if (parent) return [...blocks.slice(0, parent.index + 1), block, ...blocks.slice(parent.index + 1)];
  }
  return target.atStart ? [block, ...blocks] : [...blocks, block];
}

export function moveBlock(blocks: TreeBlock[], id: string, direction: -1 | 1): TreeBlock[] {
  const found = locate(blocks, id); if (!found) return blocks;
  const next = found.index + direction; if (next < 0 || next >= found.siblings.length) return blocks;
  return mapSiblings(blocks, found.parentId, (siblings) => { const copy = [...siblings]; [copy[found.index], copy[next]] = [copy[next], copy[found.index]]; return copy; });
}

/** Drag-and-drop within the same parent: moves `id` to the position of `targetId`. */
export function reorderBlock(blocks: TreeBlock[], id: string, targetId: string): TreeBlock[] {
  const from = locate(blocks, id); const to = locate(blocks, targetId);
  if (!from || !to || from.parentId !== to.parentId || id === targetId) return blocks;
  return mapSiblings(blocks, from.parentId, (siblings) => { const copy = [...siblings]; const [item] = copy.splice(from.index, 1); copy.splice(to.index, 0, item); return copy; });
}

export function duplicateBlock(blocks: TreeBlock[], id: string): { blocks: TreeBlock[]; copyId: string | null } {
  const found = locate(blocks, id); if (!found) return { blocks, copyId: null };
  if (found.parentId && found.siblings.length >= MAX_CHILD_BLOCKS) return { blocks, copyId: null };
  const copy = cloneWithNewIds(found.block);
  return { blocks: mapSiblings(blocks, found.parentId, (siblings) => [...siblings.slice(0, found.index + 1), copy, ...siblings.slice(found.index + 1)]), copyId: copy.id };
}

/** Depth-first list for the Layers panel. */
export function flatten(blocks: TreeBlock[], depth = 0): Array<{ block: TreeBlock; depth: number; index: number; count: number; parentId: string | null }> {
  return blocks.flatMap((block, index) => [{ block, depth, index, count: blocks.length, parentId: null as string | null }, ...(block.children ?? []).map((child, childIndex, all) => ({ block: child, depth: depth + 1, index: childIndex, count: all.length, parentId: block.id }))]);
}

export const countBlocks = (blocks: TreeBlock[]): number => blocks.reduce((total, block) => total + 1 + (block.children?.length ?? 0), 0);
