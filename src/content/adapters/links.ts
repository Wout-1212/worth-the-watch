/** A link of the page as an absolute address, without its tracking query. */
export function pageLink(element: Element, href: string | null | undefined): string | undefined {
  if (!href) return undefined;
  try {
    const url = new URL(href, element.ownerDocument.location.href);
    return url.origin + url.pathname;
  } catch {
    return undefined;
  }
}
