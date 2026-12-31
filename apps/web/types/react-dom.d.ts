// Из react-dom нам нужен только createPortal: отдельный пакет типов ради него не ставим.
declare module "react-dom" {
  export function createPortal(children: import("react").ReactNode, container: Element | DocumentFragment, key?: string | null): import("react").ReactPortal;
}
