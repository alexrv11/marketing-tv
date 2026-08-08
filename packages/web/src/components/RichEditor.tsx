import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import TextStyle from "@tiptap/extension-text-style";
import { Color } from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import { useRef } from "react";

interface Props {
  content: string;
  onChange: (html: string) => void;
}

// ── SVG icons ────────────────────────────────────────────────────────────────
const Icon = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d={d} />
  </svg>
);

const ICONS = {
  undo:        "M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z",
  redo:        "M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z",
  bold:        "M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5z",
  italic:      "M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z",
  underline:   "M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6zm-7 2v2h14v-2H5z",
  strike:      "M10.5 11.5h3l1.5 1.5H8l1.5-1.5zm1.5-9C8.41 2.5 5.5 4.91 5.5 8c0 1.03.3 1.96.81 2.76L8 9.12C7.68 8.5 7.5 7.77 7.5 7c0-1.93 2.01-3.5 4.5-3.5 1.34 0 2.55.5 3.39 1.3l1.42-1.42C15.57 2.04 13.7 1.5 12 2.5zm7.71 9.5h-2.24l-1.5-1.5H5.79L4.29 12H2l2-2h16l-2 2zm-7.71 7c2.34 0 4.23-1.31 4.23-3.5 0-.29-.04-.57-.11-.83L14.59 16H9.41l-1.54-1.5h8.26c.19-.41.37-.85.37-1.5 0-2.19-1.89-3.5-4.5-3.5-1.5 0-2.85.56-3.73 1.5H5.79L3.8 12.5C3.3 13.58 3 14.75 3 16c0 2.76 4.03 5 9 5h1z",
  alignLeft:   "M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z",
  alignCenter: "M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z",
  alignRight:  "M3 21h18v-2H3v2zm6-4h12v-2H9v2zm-6-4h18v-2H3v2zm6-4h12V7H9v2zM3 3v2h18V3H3z",
  justify:     "M3 21h18v-2H3v2zm0-4h18v-2H3v2zm0-4h18v-2H3v2zm0-4h18V7H3v2zm0-6v2h18V3H3z",
  bullet:      "M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z",
  ordered:     "M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z",
  blockquote:  "M6 17h3l2-4V7H5v6h3zm8 0h3l2-4V7h-6v6h3z",
  code:        "M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z",
  highlight:   "M7 20h2v3h6v-3h2l-5-15L7 20zm5-18c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z",
  color:       "M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z",
};

// ── Toolbar primitives ────────────────────────────────────────────────────────
const Divider = () => (
  <div style={{ width: 1, height: 20, background: "#dadce0", margin: "0 4px", flexShrink: 0 }} />
);

function Btn({
  active,
  disabled,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 28,
        height: 28,
        border: "none",
        borderRadius: 4,
        cursor: disabled ? "default" : "pointer",
        background: active ? "#c2d7f5" : "transparent",
        color: disabled ? "#bbb" : "#3c4043",
        transition: "background 0.1s",
        padding: 0,
        flexShrink: 0,
      }}
      onMouseEnter={(e) => { if (!active && !disabled) (e.currentTarget as HTMLButtonElement).style.background = "#e8eaed"; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = active ? "#c2d7f5" : "transparent"; }}
    >
      {children}
    </button>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function RichEditor({ content, onChange }: Props) {
  const colorRef = useRef<HTMLInputElement>(null);
  const highlightRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
    ],
    content,
    onUpdate({ editor }) {
      onChange(editor.getHTML());
    },
  });

  if (!editor) return null;

  const headingValue = editor.isActive("heading", { level: 1 })
    ? "h1"
    : editor.isActive("heading", { level: 2 })
    ? "h2"
    : editor.isActive("heading", { level: 3 })
    ? "h3"
    : "p";

  return (
    <div style={{ border: "1px solid #dadce0", borderRadius: 4, fontFamily: "Arial, sans-serif", boxShadow: "0 1px 3px rgba(0,0,0,.1)" }}>

      {/* ── Toolbar ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          padding: "6px 8px",
          background: "#f1f3f4",
          borderBottom: "1px solid #dadce0",
          borderRadius: "4px 4px 0 0",
          flexWrap: "wrap",
          userSelect: "none",
        }}
      >
        {/* Undo / Redo */}
        <Btn title="Undo (⌘Z)" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>
          <Icon d={ICONS.undo} />
        </Btn>
        <Btn title="Redo (⌘Y)" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>
          <Icon d={ICONS.redo} />
        </Btn>

        <Divider />

        {/* Heading / paragraph style */}
        <select
          title="Paragraph styles"
          value={headingValue}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "p") editor.chain().focus().setParagraph().run();
            else editor.chain().focus().toggleHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run();
          }}
          style={{
            height: 28,
            padding: "0 6px",
            border: "none",
            borderRadius: 4,
            background: "transparent",
            fontSize: "0.85rem",
            color: "#3c4043",
            cursor: "pointer",
            outline: "none",
            appearance: "auto",
            fontFamily: "inherit",
          }}
        >
          <option value="p">Normal text</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
        </select>

        <Divider />

        {/* Bold / Italic / Underline / Strike */}
        <Btn title="Bold (⌘B)" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Icon d={ICONS.bold} />
        </Btn>
        <Btn title="Italic (⌘I)" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Icon d={ICONS.italic} />
        </Btn>
        <Btn title="Underline (⌘U)" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <Icon d={ICONS.underline} />
        </Btn>
        <Btn title="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <Icon d={ICONS.strike} />
        </Btn>

        <Divider />

        {/* Text color */}
        <Btn
          title="Text color"
          onClick={() => colorRef.current?.click()}
        >
          <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
            <Icon d={ICONS.color} size={16} />
            <div style={{ width: 14, height: 3, borderRadius: 1, background: editor.getAttributes("textStyle").color ?? "#000" }} />
          </div>
        </Btn>
        <input
          ref={colorRef}
          type="color"
          style={{ display: "none" }}
          defaultValue="#000000"
          onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
        />

        {/* Highlight */}
        <Btn
          title="Highlight color"
          active={editor.isActive("highlight")}
          onClick={() => highlightRef.current?.click()}
        >
          <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
            <Icon d={ICONS.highlight} size={16} />
            <div style={{ width: 14, height: 3, borderRadius: 1, background: "#ffff00" }} />
          </div>
        </Btn>
        <input
          ref={highlightRef}
          type="color"
          style={{ display: "none" }}
          defaultValue="#ffff00"
          onChange={(e) => editor.chain().focus().toggleHighlight({ color: e.target.value }).run()}
        />

        <Divider />

        {/* Alignment */}
        <Btn title="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}>
          <Icon d={ICONS.alignLeft} />
        </Btn>
        <Btn title="Align center" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}>
          <Icon d={ICONS.alignCenter} />
        </Btn>
        <Btn title="Align right" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}>
          <Icon d={ICONS.alignRight} />
        </Btn>
        <Btn title="Justify" active={editor.isActive({ textAlign: "justify" })} onClick={() => editor.chain().focus().setTextAlign("justify").run()}>
          <Icon d={ICONS.justify} />
        </Btn>

        <Divider />

        {/* Lists */}
        <Btn title="Bulleted list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <Icon d={ICONS.bullet} />
        </Btn>
        <Btn title="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <Icon d={ICONS.ordered} />
        </Btn>

        <Divider />

        {/* Blockquote / Code */}
        <Btn title="Blockquote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          <Icon d={ICONS.blockquote} />
        </Btn>
        <Btn title="Code block" active={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
          <Icon d={ICONS.code} />
        </Btn>
      </div>

      {/* ── Editor area ── */}
      <div style={{ background: "#f8f9fa", padding: "24px 0", minHeight: 280, overflowY: "auto" }}>
        {/* Paper page */}
        <div
          style={{
            maxWidth: 680,
            margin: "0 auto",
            background: "#fff",
            boxShadow: "0 1px 3px rgba(0,0,0,.2)",
            minHeight: 240,
            padding: "48px 56px",
          }}
        >
          <style>{`
            .tiptap { outline: none; font-size: 1rem; line-height: 1.7; color: #202124; }
            .tiptap p { margin: 0 0 0.75em; }
            .tiptap h1 { font-size: 2em; font-weight: 700; margin: 0 0 0.5em; }
            .tiptap h2 { font-size: 1.5em; font-weight: 700; margin: 0 0 0.5em; }
            .tiptap h3 { font-size: 1.17em; font-weight: 700; margin: 0 0 0.5em; }
            .tiptap ul, .tiptap ol { padding-left: 1.5em; margin: 0 0 0.75em; }
            .tiptap li { margin-bottom: 0.25em; }
            .tiptap blockquote { border-left: 4px solid #dadce0; margin: 0 0 0.75em; padding: 4px 16px; color: #5f6368; }
            .tiptap code { background: #f1f3f4; padding: 2px 6px; border-radius: 4px; font-size: 0.9em; }
            .tiptap pre { background: #f1f3f4; padding: 12px 16px; border-radius: 4px; overflow-x: auto; margin: 0 0 0.75em; }
            .tiptap pre code { background: none; padding: 0; }
            .tiptap mark { border-radius: 2px; }
            .tiptap p.is-editor-empty:first-child::before { content: attr(data-placeholder); color: #9aa0a6; float: left; height: 0; pointer-events: none; }
          `}</style>
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
