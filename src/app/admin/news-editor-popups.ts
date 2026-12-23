import { isTextSelection, type Editor } from "@tiptap/core";

type Point = { x: number; y: number };
const selectionDelay = 1000;
const inset = 8;

function viewportBounds() {
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  const top = viewport?.offsetTop ?? 0;
  return {
    left,
    top,
    right: left + (viewport?.width ?? document.documentElement.clientWidth),
    bottom: top + (viewport?.height ?? document.documentElement.clientHeight),
  };
}

function position(panel: HTMLElement, point: Point, selectionBottom?: number) {
  panel.hidden = false;
  const viewport = viewportBounds();
  const { offsetWidth: width, offsetHeight: height } = panel;
  const centered = selectionBottom !== undefined;
  const left = centered ? point.x - width / 2 : point.x;
  const above = point.y - height - inset;
  const top = centered ? (above >= viewport.top + inset ? above : selectionBottom + inset) : point.y;
  panel.style.left = Math.max(viewport.left + inset, Math.min(left, viewport.right - width - inset)) + "px";
  panel.style.top = Math.max(viewport.top + inset, Math.min(top, viewport.bottom - height - inset)) + "px";
}

export function attachEditorPopups(editor: Editor, surface: HTMLElement, selectionToolbar: HTMLElement, contextMenu: HTMLElement) {
  const editorDOM = editor.view.dom;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let selecting = false;

  function dismiss() {
    clearTimeout(timer);
    timer = undefined;
    selectionToolbar.hidden = true;
    contextMenu.hidden = true;
  }

  function placeSelectionToolbar() {
    const selection = document.getSelection();
    if (!editor.view.hasFocus() || surface.hidden || !isTextSelection(editor.state.selection)
      || editor.state.selection.empty || !selection?.rangeCount || !editorDOM.contains(selection.anchorNode)) {
      selectionToolbar.hidden = true;
      return;
    }
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    const clip = surface.getBoundingClientRect();
    const viewport = viewportBounds();
    const left = Math.max(rect.left, clip.left, viewport.left);
    const right = Math.min(rect.right, clip.right, viewport.right);
    const top = Math.max(rect.top, clip.top, viewport.top);
    const bottom = Math.min(rect.bottom, clip.bottom, viewport.bottom);
    if (bottom <= top || right <= left) {
      selectionToolbar.hidden = true;
      return;
    }
    position(selectionToolbar, { x: (left + right) / 2, y: top }, bottom);
  }

  function scheduleSelectionToolbar() {
    clearTimeout(timer);
    timer = undefined;
    selectionToolbar.hidden = true;
    if (!selecting && contextMenu.hidden && editor.view.hasFocus() && !editor.state.selection.empty) {
      timer = setTimeout(() => {
        timer = undefined;
        placeSelectionToolbar();
      }, selectionDelay);
    }
  }

  function openContextMenu(point: Point) {
    dismiss();
    position(contextMenu, point);
    const firstItem = contextMenu.querySelector<HTMLButtonElement>("button:not([disabled]):not([hidden])");
    firstItem?.focus({ preventScroll: true });
    // Tiptap may restore editor focus on the next animation frame after formatting.
    // Keep keyboard focus in the menu if that pending restoration runs.
    requestAnimationFrame(() => {
      if (!contextMenu.hidden && (editorDOM.contains(document.activeElement) || document.activeElement === document.body)) {
        firstItem?.focus({ preventScroll: true });
      }
    });
  }

  function owns(target: EventTarget | null) {
    return target instanceof Node && [editorDOM, selectionToolbar, contextMenu].some(element => element.contains(target));
  }

  // Keep the editor's range when a pointer activates a formatting control.
  for (const panel of [selectionToolbar, contextMenu]) {
    panel.addEventListener("pointerdown", event => {
      if (event.button === 0) event.preventDefault();
    });
  }
  document.addEventListener("pointerdown", event => {
    if (event.target instanceof Node && (selectionToolbar.contains(event.target) || contextMenu.contains(event.target))) return;
    dismiss();
    selecting = event.button === 0 && event.target instanceof Node && editorDOM.contains(event.target);
  }, true);
  function finishSelection() {
    if (selecting) {
      selecting = false;
      scheduleSelectionToolbar();
    }
  }
  document.addEventListener("pointerup", finishSelection);
  document.addEventListener("pointercancel", finishSelection);
  document.addEventListener("focusin", event => {
    if (!owns(event.target)) dismiss();
  });
  document.addEventListener("scroll", event => {
    if (event.target instanceof Node && contextMenu.contains(event.target)) return;
    if (!contextMenu.hidden) dismiss();
    if (!selectionToolbar.hidden) placeSelectionToolbar();
  }, true);
  window.addEventListener("resize", dismiss);
  window.addEventListener("blur", dismiss);
  window.visualViewport?.addEventListener("resize", dismiss);
  editor.on("selectionUpdate", scheduleSelectionToolbar);
  editor.on("transaction", () => {
    if (!selectionToolbar.hidden) placeSelectionToolbar();
  });

  editorDOM.addEventListener("contextmenu", event => {
    if (event.shiftKey || surface.hidden || (event instanceof PointerEvent && event.pointerType === "touch")) return;
    event.preventDefault();
    const { clientX: x, clientY: y } = event;
    const position = editor.view.posAtCoords({ left: x, top: y });
    const { from, to } = editor.state.selection;
    if (position && (position.pos < from || position.pos > to || from === to)) {
      editor.commands.setTextSelection(position.pos);
    }
    openContextMenu({ x, y });
  });
  editorDOM.addEventListener("keydown", event => {
    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
    event.preventDefault();
    const caret = editor.view.coordsAtPos(editor.state.selection.head);
    openContextMenu({ x: caret.left, y: caret.bottom });
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || (contextMenu.hidden && selectionToolbar.hidden && timer === undefined)) return;
    event.preventDefault();
    const restoreFocus = contextMenu.contains(document.activeElement);
    dismiss();
    if (restoreFocus) editor.view.focus();
  }, true);
  contextMenu.addEventListener("keydown", event => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...contextMenu.querySelectorAll<HTMLButtonElement>("button:not([disabled])")].filter(button => button.getClientRects().length);
    const index = items.findIndex(item => item === document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  });

  return dismiss;
}
