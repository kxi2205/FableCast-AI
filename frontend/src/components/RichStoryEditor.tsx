import Placeholder from "@tiptap/extension-placeholder";
import Underline from "@tiptap/extension-underline";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Heading1,
  Heading2,
  Italic,
  Minus,
  Quote,
  Redo,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo,
} from "lucide-react";
import { useEffect } from "react";

interface RichStoryEditorProps {
  content: string;
  onChange: (html: string) => void;
  chapterKey: string;
}

export function RichStoryEditor({ content, onChange, chapterKey }: RichStoryEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      Placeholder.configure({
        placeholder:
          "Write your chapter like a real manuscript — use Bold, Italic, Underline, dialogue, and scene breaks. When ready, click 'Scan Chapter for Cast' to auto-detect characters and plot beats.",
      }),
    ],
    content,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
    editorProps: {
      attributes: {
        class:
          "min-h-full focus:outline-none font-editorial text-[15px] leading-7 text-zinc-100 space-y-3.5 px-3.5 py-3 sm:text-[17px] sm:leading-8 sm:space-y-4 sm:px-6 sm:py-5",
      },
    },
  });

  // Sync editor content only when switching chapters
  useEffect(() => {
    if (editor && editor.getHTML() !== content) {
      editor.commands.setContent(content || "<p></p>", false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterKey, editor]);

  if (!editor) return null;

  const plainText = editor.getText().trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;

  const toolBtn = (active: boolean) =>
    `rounded-lg p-1.5 transition ${
      active
        ? "bg-violet-600 text-white"
        : "text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
    }`;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d16]">
      {/* Formatting Toolbar — single clean scrollable row on mobile */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#131320] px-2.5 py-1.5 sm:px-3 sm:py-2">
        <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto overflow-y-hidden sm:gap-1">
          <button
            type="button"
            title="Bold (Ctrl+B)"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={toolBtn(editor.isActive("bold"))}
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Italic (Ctrl+I)"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={toolBtn(editor.isActive("italic"))}
          >
            <Italic className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Underline (Ctrl+U)"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={toolBtn(editor.isActive("underline"))}
          >
            <UnderlineIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Strikethrough"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={toolBtn(editor.isActive("strike"))}
          >
            <Strikethrough className="h-4 w-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-white/10" />

          <button
            type="button"
            title="Heading 1"
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            className={toolBtn(editor.isActive("heading", { level: 1 }))}
          >
            <Heading1 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Heading 2"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={toolBtn(editor.isActive("heading", { level: 2 }))}
          >
            <Heading2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Blockquote"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={toolBtn(editor.isActive("blockquote"))}
          >
            <Quote className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Scene Divider"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            className={toolBtn(false)}
          >
            <Minus className="h-4 w-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-white/10" />

          <button
            type="button"
            title="Undo"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100 disabled:opacity-30"
          >
            <Undo className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Redo"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100 disabled:opacity-30"
          >
            <Redo className="h-4 w-4" />
          </button>
        </div>

        <span className="shrink-0 text-[11px] font-medium text-zinc-500 sm:text-xs">
          {wordCount.toLocaleString()}w
        </span>
      </div>

      {/* Document Surface (scrolls internally when content grows) */}
      <div className="tiptap-doc min-h-0 flex-1 overflow-y-auto bg-[#0c0c14]">
        <EditorContent editor={editor} className="h-full" />
      </div>
    </div>
  );
}
