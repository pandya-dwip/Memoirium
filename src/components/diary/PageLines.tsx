interface PageLinesProps {
  /** Handwritten lines to set on the rules. Visual only in M2; the editor replaces this in M3. */
  lines: readonly string[];
}

/** The ruled writing area of a page. Each line of text sits on one rule. */
export function PageLines({ lines }: PageLinesProps) {
  return (
    <div className="page-lines">
      {lines.map((line, index) => (
        <p key={index} className="page-lines__text">
          {line}
        </p>
      ))}
    </div>
  );
}
