
const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};
export function ChevronDown(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
export function PanelLeftOpen(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d="m14 8 3 4-3 4" />
    </svg>
  );
}
export function LayersIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 14 9 5 9-5" />
    </svg>
  );
}
export function PaletteIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <path d="M12 21a9 9 0 1 1 9-9c0 1.7-1.3 3-3 3h-1.5a2 2 0 0 0-1.4 3.4A2 2 0 0 1 12 21Z" />
      <circle cx="7.5" cy="11.5" r="1" /><circle cx="12" cy="7.5" r="1" /><circle cx="16.5" cy="11.5" r="1" />
    </svg>
  );
}
export function DocIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </svg>
  );
}
export function SearchIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
    </svg>
  );
}
export function SparkleIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 0 0 4 4 4 4 0 0 0-4 4 4 4 0 0 0-4-4 4 4 0 0 0 4-4Z" />
    </svg>
  );
}
export function GearIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <path d="M10.01 5.5 L 10.24 2.97 L 13.76 2.97 L 13.99 5.5 A 6.8 6.8 0 0 1 15.19 6 L 17.14 4.37 L 19.63 6.86 L 18 8.81 A 6.8 6.8 0 0 1 18.5 10.01 L 21.03 10.24 L 21.03 13.76 L 18.5 13.99 A 6.8 6.8 0 0 1 18 15.19 L 19.63 17.14 L 17.14 19.63 L 15.19 18 A 6.8 6.8 0 0 1 13.99 18.5 L 13.76 21.03 L 10.24 21.03 L 10.01 18.5 A 6.8 6.8 0 0 1 8.81 18 L 6.86 19.63 L 4.37 17.14 L 6 15.19 A 6.8 6.8 0 0 1 5.5 13.99 L 2.97 13.76 L 2.97 10.24 L 5.5 10.01 A 6.8 6.8 0 0 1 6 8.81 L 4.37 6.86 L 6.86 4.37 L 8.81 6 A 6.8 6.8 0 0 1 10.01 5.5 Z" />
      <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
    </svg>
  );
}
export function PlusIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
export function DownloadIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props} {...stroke}>
      <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16" />
    </svg>
  );
}
export function GithubIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props} aria-hidden>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55v-2.14c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.75 2.68 1.25 3.34.95.1-.74.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.05 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 2.87-.39c.97 0 1.95.13 2.87.39 2.19-1.49 3.15-1.18 3.15-1.18.62 1.59.23 2.76.11 3.05.73.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.67.41.35.78 1.05.78 2.12v3.14c0 .3.2.66.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

// Drawn on one 24-unit grid with one line weight, so a row of them reads as a set.
const icon = (paths) => function Icon(props) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" {...props} {...stroke}>{paths}</svg>;
};
export const CloseIcon = icon(<path d="M18 6 6 18M6 6l12 12" />);
export const CheckIcon = icon(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const MoreIcon = icon(<><circle cx="5" cy="12" r=".9" fill="currentColor" /><circle cx="12" cy="12" r=".9" fill="currentColor" /><circle cx="19" cy="12" r=".9" fill="currentColor" /></>);
export const BackIcon = icon(<path d="M19 12H5m6-6-6 6 6 6" />);
export const ChatsIcon = icon(<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 20l1.6-4.6A7.5 7.5 0 1 1 20 11.5Z" />);
export const SlidesIcon = icon(<><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M12 17v4" /></>);
export const ShieldIcon = icon(<><path d="m12 3 7 3v5.5c0 4.3-2.8 7.7-7 9.5-4.2-1.8-7-5.2-7-9.5V6l7-3Z" /><path d="m9 12 2 2 4-4" /></>);
export const RefreshIcon = icon(<><path d="M20 11a8 8 0 1 0-.6 4" /><path d="M20 5v6h-6" /></>);
export const UndoIcon = icon(<><path d="M8 5 4 9l4 4" /><path d="M4 9h10a5.5 5.5 0 0 1 0 11h-4" /></>);
export const RedoIcon = icon(<><path d="m16 5 4 4-4 4" /><path d="M20 9H10a5.5 5.5 0 0 0 0 11h4" /></>);
export const HistoryIcon = icon(<><path d="M4 11.5a8 8 0 1 1 2.4 6.2" /><path d="M4 5v6h6M12 8v4.5l3 1.8" /></>);
export const PlayIcon = icon(<path d="M8 5.5v13l10.5-6.5L8 5.5Z" />);
export const WarnIcon = icon(<path d="M12 4 21 20H3zM12 10v4.5M12 17v.2" />);
export const TextIcon = icon(<path d="M5 7V5h14v2M12 5v14m-3 0h6" />);
export const ShapesIcon = icon(<><rect x="3.5" y="3.5" width="10" height="10" rx="1.5" /><circle cx="15.5" cy="15.5" r="5" /></>);
export const ImageIcon = icon(<><rect x="3" y="4.5" width="18" height="15" rx="2" /><circle cx="8.5" cy="10" r="1.6" /><path d="m4 17.5 5-4.5 3.5 3 3.5-3.5 4.5 4" /></>);
export const ChartIcon = icon(<path d="M4 4v16h16M9 16v-4m4 4V8m4 8v-6" />);
export const TableIcon = icon(<><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M3.5 14.5h17M10 9.5v10" /></>);
export const ChatIcon = icon(<path d="M4 6.500A2.500 2.500 0 0 1 6.500 4h11A2.500 2.500 0 0 1 20 6.500v7a2.500 2.500 0 0 1-2.500 2.500H11l-4.500 4v-4A2.500 2.500 0 0 1 4 13.500v-7Z" />);
export const StarIcon = icon(<path d="m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9 12 4Z" />);
export const LayoutIcon = icon(<><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M12 9.5v10" /></>);
export const SlidersIcon = icon(<><path d="M4 7h9m5 0h2M4 17h2m5 0h9" /><circle cx="15.5" cy="7" r="2.2" /><circle cx="8.5" cy="17" r="2.2" /></>);
export const PencilIcon = icon(<path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4L16.5 4.5Z" />);
export const TrashIcon = icon(<path d="M4.5 7h15M10 7V4.5h4V7m-7.5 0 .8 12.5h9.4L17.5 7M10 11v5m4-5v5" />);
export const UploadIcon = icon(<path d="M12 16V4m0 0L8 8m4-4 4 4M4 20h16" />);
export const MotionIcon = icon(<><circle cx="15.5" cy="12" r="5" /><path d="M3 7.5h6M2 12h5.500M3 16.500h6" /></>);
export const SpeakIcon = icon(<><circle cx="8.500" cy="8.500" r="3.500" /><path d="M2 19.500a6.500 6.500 0 0 1 13 0" /><path d="M16 6.500a5 5 0 0 1 0 5M19 4.500a9 9 0 0 1 0 9" /></>);
export const UserIcon = icon(<><circle cx="12" cy="8.5" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>);
export const NotesIcon = icon(<path d="M5 6h14M5 11h14M5 16h8" />);
export const SendIcon = icon(<path d="M12 19V5m-6 6 6-6 6 6" />);
export const ClipIcon = icon(<path d="m20 11.5-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7" />);
export const StopIcon = icon(<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />);
export const LineIcon = icon(<path d="M5 19 19 5" />);
export const MinusIcon = icon(<path d="M5 12h14" />);
export const MenuIcon = icon(<path d="M4 7h16M4 12h16M4 17h16" />);
export const KeyIcon = icon(<><circle cx="8" cy="15.5" r="4" /><path d="m11 12.5 8-8m-3 3 2.5 2.5" /></>);
export const SunIcon = icon(<><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2m0 15v2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4M2.5 12h2m15 0h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>);
export const MoonIcon = icon(<path d="M20 13.5A8 8 0 1 1 10.5 4a6.3 6.3 0 0 0 9.5 9.5Z" />);
export const ScreenIcon = icon(<><rect x="3" y="4.5" width="18" height="12" rx="2" /><path d="M8.5 20h7" /></>);
export const BuildingIcon = icon(<path d="M4 20h16M6 20V9l6-4 6 4v11M10 20v-5h4v5M10 11h.01M14 11h.01" />);
export const BookmarkIcon = icon(<path d="M7 4h10v16l-5-4-5 4V4Z" />);
export const ChevronIcon = icon(<path d="m9 5 7 7-7 7" />);
export const LockIcon = icon(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const UnlockIcon = icon(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 7.5-2" /></>);
export const EyeIcon = icon(<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></>);
export const EyeOffIcon = icon(<><path d="M4 4l16 16M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.6M6.3 7.6A15.500 15.500 0 0 0 2.500 12s3.500 6.500 9.500 6.500c1.700 0 3.200-.500 4.500-1.200" /></>);
export const AlignLeftIcon = icon(<path d="M4 6h16M4 12h10M4 18h13" />);
export const AlignCenterIcon = icon(<path d="M4 6h16M7 12h10M5.500 18h13" />);
export const AlignRightIcon = icon(<path d="M4 6h16M10 12h10M7 18h13" />);
export const CutIcon = icon(<><circle cx="6.500" cy="17.500" r="2.500" /><circle cx="17.500" cy="17.500" r="2.500" /><path d="M8 15.500 16.500 4M16 15.500 7.500 4" /></>);
export const PasteIcon = icon(<><rect x="5.500" y="5" width="13" height="15" rx="2" /><path d="M9 5a3 2 0 0 1 6 0v2H9V5Z" /></>);
export const DuplicateIcon = icon(<><rect x="8.500" y="8.500" width="11" height="11" rx="2" /><path d="M15.500 8.500v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2M14 11.500v5m-2.500-2.500h5" /></>);
export const BrushIcon = icon(<><rect x="5" y="4" width="13" height="5" rx="1.500" /><path d="M18 6.500h2V12h-8v3" /><rect x="10.500" y="15" width="3" height="5" rx="1" /></>);
export const ShrinkIcon = icon(<path d="M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5" />);
export const GroupIcon = icon(<><rect x="4" y="4" width="16" height="16" rx="1" strokeDasharray="3 3" /><rect x="7.500" y="7.500" width="5" height="5" /><rect x="11.500" y="11.500" width="5" height="5" /></>);
export const ToFrontIcon = icon(<><rect x="8" y="8" width="8" height="8" rx="1" fill="currentColor" /><path d="M5 12V5h7M19 12v7h-7" /></>);
export const ToBackIcon = icon(<><path d="M9 9h6v6H9z" /><rect x="4" y="4" width="7" height="7" rx="1" fill="currentColor" /><rect x="13" y="13" width="7" height="7" rx="1" fill="currentColor" /></>);
export const ForwardIcon = icon(<path d="M12 20V5m-5 5 5-5 5 5" />);
export const BackwardIcon = icon(<path d="M12 4v15m-5-5 5 5 5-5" />);
export const SelectIcon = icon(<rect x="4.500" y="4.500" width="15" height="15" rx="1.500" strokeDasharray="3.500 3" />);
export const StrikeIcon = icon(<path d="M4 12h16M16.500 7.500C16 5.500 14.300 4.500 12 4.500c-2.600 0-4.500 1.300-4.500 3.500 0 1 .4 1.700 1 2.300M7.500 16c.4 2.200 2.200 3.500 4.700 3.500 2.700 0 4.600-1.400 4.600-3.600 0-.7-.2-1.300-.5-1.900" />);
export const ListIcon = icon(<><path d="M9.500 6.500H20M9.500 12H20M9.500 17.500H20" /><circle cx="5" cy="6.500" r=".9" fill="currentColor" /><circle cx="5" cy="12" r=".9" fill="currentColor" /><circle cx="5" cy="17.500" r=".9" fill="currentColor" /></>);
export const SpacingIcon = icon(<path d="M11 6h9M11 12h9M11 18h9M5.500 5v14m-2.200-11.800L5.500 5l2.200 2.200m-4.400 9.600L5.500 19l2.200-2.200" />);
export const LinkIcon = icon(<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1" />);
export const PinIcon = icon(<path d="M9 4h6l-.800 5.500 3.300 3.500H6.500l3.300-3.500L9 4Zm3 9v7" />);
export const PointerIcon = icon(<><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M12 3.500v2.500m0 12v2.500M3.500 12H6m12 0h2.500" /></>);
export const EraserIcon = icon(<path d="m13.500 5.500 6 6-7.500 7.500H8.500L4.500 15l9-9.500ZM9 10l6 6m-3 3h8" />);
export const FullScreenIcon = icon(<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />);
export const KeyboardIcon = icon(<><rect x="2.500" y="6" width="19" height="12" rx="2" /><path d="M6 10h.01M9.500 10h.01M13 10h.01M16.500 10h.01M7.500 14h9" /></>);
export const DropperIcon = icon(<><path d="m13 7 4 4" /><path d="M15 5.500a2.100 2.100 0 0 1 3 0l.5.5a2.100 2.100 0 0 1 0 3L16 11.500 12.500 8Z" /><path d="m13 9-8 8v2h2l8-8" /></>);
export const GridIcon = icon(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.500" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.500" width="6.5" height="6.5" rx="1.5" /><rect x="13.500" y="13.500" width="6.5" height="6.5" rx="1.5" /></>);
export const CopyIcon = icon(<><rect x="8.500" y="8.500" width="11" height="11" rx="2" /><path d="M15.500 5.500a1 1 0 0 0-1-1h-8a2 2 0 0 0-2 2v8a1 1 0 0 0 1 1" /></>);
export const CropIcon = icon(<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14" />);
export const FlipHIcon = icon(<path d="M12 3v18M8 7 3 18h5zM16 7l5 11h-5z" />);
export const SwapTonesIcon = icon(<><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" /></>);
export const FlipVIcon = icon(<path d="M3 12h18M7 8l11-5v5zM7 16l11 5v-5z" />);
export const ElementsIcon = icon(<><circle cx="7.5" cy="7.5" r="4" /><path d="M13.5 20.5h7v-7h-7zM17 3.5l4 7h-8zM4 14l6.5 6.5M10.5 14 4 20.5" /></>);
export const RulerIcon = icon(<><rect x="2.500" y="8" width="19" height="8" rx="1.500" /><path d="M6.500 8v3M10 8v4.500M13.500 8v3M17 8v4.500" /></>);
export const ScrollIcon = icon(<><path d="M5 2.500V6a1.500 1.500 0 0 0 1.500 1.500h11A1.500 1.500 0 0 0 19 6V2.500" /><rect x="5" y="10.500" width="14" height="7" rx="1.500" /><path d="M6 21.500a1.500 1.500 0 0 1 1-1h10a1.500 1.500 0 0 1 1 1" /></>);
export const SlideIcon = icon(<rect x="3" y="5.500" width="18" height="13" rx="2" />);
export const StripIcon = icon(<><rect x="4" y="3.500" width="16" height="10.500" rx="1.800" /><rect x="2.500" y="17" width="5" height="3.500" rx="1" /><rect x="9.500" y="17" width="5" height="3.500" rx="1" fill="currentColor" /><rect x="16.500" y="17" width="5" height="3.500" rx="1" /></>);
export const FilmIcon = icon(<><rect x="6" y="3" width="12" height="4.700" rx="1.200" /><rect x="6" y="9.650" width="12" height="4.700" rx="1.200" fill="currentColor" /><rect x="6" y="16.300" width="12" height="4.700" rx="1.200" /></>);
export const PencilNewIcon = icon(<><path d="M11 5H7a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-4" /><path d="M18.200 3.800a1.800 1.800 0 0 1 2.500 2.500L13 14l-3.300.8.8-3.300 7.700-7.700Z" /></>);
export const OpenOutIcon = icon(<path d="M7 17 17 7M9 7h8v8" />);
export const ArrowDownIcon = icon(<path d="M12 5v14m-6-6 6 6 6-6" />);
export const FolderIcon = icon(<path d="M3.500 7.500a2 2 0 0 1 2-2h3.700a2 2 0 0 1 1.500.700l1 1.100h6.800a2 2 0 0 1 2 2v7.200a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" />);
export const HomeIcon = icon(<path d="m4 11 8-7 8 7M6 9.500V20h4.500v-5.500h3V20H18V9.500" />);
