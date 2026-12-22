import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Renders Markdown (headings, tables, checklists). Raw HTML in the text is not rendered.
export default function Markdown({ children }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children || ""}</ReactMarkdown>
    </div>
  );
}
