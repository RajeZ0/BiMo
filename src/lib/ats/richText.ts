export interface RichSegment {
  text: string;
  bold: boolean;
}

export function parseBoldSegments(input: string): RichSegment[] {
  const raw = input || "";
  if (!raw.includes("**")) {
    return [{ text: raw, bold: false }];
  }

  const segments: RichSegment[] = [];
  const regex = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: raw.slice(lastIndex, match.index), bold: false });
    }
    if (match[1]) {
      segments.push({ text: match[1], bold: true });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    segments.push({ text: raw.slice(lastIndex), bold: false });
  }

  return segments.length > 0 ? segments : [{ text: raw, bold: false }];
}

export function serializeEditableToMarkdown(el: HTMLElement): string {
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || "";
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const elem = node as HTMLElement;
      const tag = elem.tagName.toUpperCase();
      const inner = Array.from(elem.childNodes).map(walk).join("");
      if (tag === "STRONG" || tag === "B") {
        const trimmed = inner.trim();
        return trimmed ? `**${trimmed}**` : inner;
      }
      return inner;
    }
    return "";
  };

  return walk(el).replace(/\s+/g, " ").trim();
}
