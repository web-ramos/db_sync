import { useEffect, useRef } from "preact/hooks";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap } from "@codemirror/commands";
import { StreamLanguage } from "@codemirror/language";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { oneDark } from "@codemirror/theme-one-dark";
import { Save } from "lucide-preact";
import { theme } from "../store/ui";

interface Props {
  value: string;
  onSave: (value: string) => void;
}

export function CmEditor({ value, onSave }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const initialValueRef = useRef(value);

  useEffect(() => {
    if (!containerRef.current) return;
    initialValueRef.current = value;

    const isDark = theme.value === "dark";
    const extensions = [
      keymap.of([
        ...defaultKeymap,
        {
          key: "Mod-s",
          run: (v) => {
            doSave(v.state.doc.toString());
            return true;
          },
        },
      ]),
      StreamLanguage.define(shell),
      EditorView.lineWrapping,
      ...(isDark ? [oneDark] : []),
    ];

    const state = EditorState.create({ doc: value, extensions });
    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [value, theme.value]);

  function doSave(content: string): void {
    // Guard: don't silently save empty content if original was non-empty
    if (!content.trim() && initialValueRef.current.trim()) {
      if (!confirm("Content is empty. Save anyway?")) return;
    }
    onSave(content);
  }

  function handleSave(): void {
    const view = viewRef.current;
    if (view) doSave(view.state.doc.toString());
  }

  return (
    <div>
      <div ref={containerRef} />
      <div class="d-flex justify-content-end mt-1">
        <button
          class="btn btn-sm btn-primary"
          onClick={handleSave}
          title="Save (Ctrl+S)"
        >
          <Save size={14} /> Save
        </button>
      </div>
    </div>
  );
}
