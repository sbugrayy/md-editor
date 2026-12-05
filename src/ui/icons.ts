/** The only icons the app uses (Lucide, ISC licence). Importing them one by one keeps the bundle small. */
import {
  Bold,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CloudUpload,
  Columns2,
  Code,
  createElement,
  ExternalLink,
  Eye,
  FileCode,
  FilePlus,
  FileText,
  FolderOpen,
  Heading,
  Image,
  Italic,
  Link,
  List,
  ListOrdered,
  Minus,
  Monitor,
  Moon,
  PanelLeft,
  Pencil,
  Plus,
  Quote,
  Search,
  Settings,
  SquareCode,
  Strikethrough,
  Sun,
  Table,
  X,
} from 'lucide';

const ICONS = {
  bold: Bold,
  check: Check,
  columns: Columns2,
  chevronDown: ChevronDown,
  chevronRight: ChevronRight,
  chevronUp: ChevronUp,
  cloudUpload: CloudUpload,
  code: Code,
  codeBlock: SquareCode,
  externalLink: ExternalLink,
  eye: Eye,
  fileCode: FileCode,
  filePlus: FilePlus,
  fileText: FileText,
  folderOpen: FolderOpen,
  heading: Heading,
  image: Image,
  italic: Italic,
  link: Link,
  list: List,
  listOrdered: ListOrdered,
  minus: Minus,
  monitor: Monitor,
  moon: Moon,
  panelLeft: PanelLeft,
  pencil: Pencil,
  plus: Plus,
  quote: Quote,
  search: Search,
  settings: Settings,
  strikethrough: Strikethrough,
  sun: Sun,
  table: Table,
  x: X,
} as const;

export type IconName = keyof typeof ICONS;

/** One consistent size, stroke and alignment for every icon. */
export function icon(name: IconName, size = 16): SVGElement {
  return createElement(ICONS[name], {
    width: size,
    height: size,
    'stroke-width': 1.75,
    class: 'icon',
    'aria-hidden': 'true',
    focusable: 'false',
  });
}

/** Fills every `<span data-icon="name">` under `root` with its icon (optional `data-icon-size`). */
export function hydrateIcons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    const size = Number(el.dataset.iconSize) || 16;
    el.replaceChildren(icon(el.dataset.icon as IconName, size));
  });
}
