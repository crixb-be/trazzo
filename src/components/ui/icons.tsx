/**
 * Iconografía propia de TRAZZO.
 *
 * Todos los iconos de la app salen de aquí (Phosphor, variantes SSR) con los nombres
 * que ya usa el código. Así la línea visual es una sola y cambiarla es tocar un archivo:
 * trazo uniforme, terminaciones rectas y la variante «duotone» para las piezas de marca
 * (tiles, disciplinas) y «fill» para el estado activo de la navegación.
 */
import { forwardRef, type ForwardRefExoticComponent, type RefAttributes } from "react";
import type { Icon as PhosphorIcon, IconProps, IconWeight } from "@phosphor-icons/react";
import {
  ArrowCounterClockwise,
  ArrowRight as PhArrowRight,
  ArrowSquareOut,
  ArrowUpRight as PhArrowUpRight,
  ArrowsClockwise,
  BookOpenText,
  Briefcase as PhBriefcase,
  Calculator as PhCalculator,
  Camera as PhCamera,
  Car as PhCar,
  CaretDown,
  CaretLeft,
  CaretRight,
  ChatText,
  Check as PhCheck,
  CheckCircle,
  CircleNotch,
  ClipboardText as PhClipboardText,
  Cloud as PhCloud,
  CloudArrowUp,
  CloudSlash,
  CloudWarning,
  Compass as PhCompass,
  CompassTool,
  Copy as PhCopy,
  Cube as PhCube,
  DoorOpen as PhDoorOpen,
  DotsThree,
  DownloadSimple,
  Drop as PhDrop,
  EnvelopeSimple,
  Eye as PhEye,
  FileArrowUp,
  FileText as PhFileText,
  FileXls as PhFileXls,
  FloppyDisk,
  FolderOpen as PhFolderOpen,
  FolderPlus as PhFolderPlus,
  Footprints as PhFootprints,
  FunnelSimple,
  HardDrive as PhHardDrive,
  HouseLine,
  IdentificationCard,
  ImageSquare,
  Images as PhImages,
  Info as PhInfo,
  Key,
  Lightning as PhLightning,
  LineSegments as PhLineSegments,
  Lock as PhLock,
  MagnifyingGlass,
  Microphone,
  Minus as PhMinus,
  Moon as PhMoon,
  NotePencil,
  PaintRoller as PhPaintRoller,
  PaperPlaneRight,
  PencilSimpleLine,
  Plus as PhPlus,
  Printer as PhPrinter,
  Ruler as PhRuler,
  ShieldCheck as PhShieldCheck,
  Shower,
  SignOut,
  SlidersHorizontal as PhSlidersHorizontal,
  Sparkle,
  Square as PhSquare,
  Star as PhStar,
  Sun as PhSun,
  Trash,
  TreeStructure,
  UploadSimple,
  User,
  Wall as PhWall,
  Warning,
  Waves as PhWaves,
  WifiHigh,
  WifiSlash,
  Wheelchair,
  X as PhX,
  XCircle as PhXCircle,
} from "@phosphor-icons/react/dist/ssr";

export type AppIconProps = IconProps;
export type AppIcon = ForwardRefExoticComponent<AppIconProps & RefAttributes<SVGSVGElement>>;
export type { IconWeight };

/** Tamaño por defecto de 24 px (el mismo que tenía la app) y peso «regular». */
function icon(Base: PhosphorIcon, name: string, defaultWeight: IconWeight = "regular"): AppIcon {
  const Wrapped = forwardRef<SVGSVGElement, AppIconProps>(function AppIconImpl(
    { size = 24, weight = defaultWeight, ...rest },
    ref,
  ) {
    return <Base ref={ref} size={size} weight={weight} {...rest} />;
  });
  Wrapped.displayName = name;
  return Wrapped;
}

export const Accessibility = icon(Wheelchair, "Accessibility");
export const AlertTriangle = icon(Warning, "AlertTriangle");
export const ArrowRight = icon(PhArrowRight, "ArrowRight");
export const ArrowUpRight = icon(PhArrowUpRight, "ArrowUpRight");
export const BookOpen = icon(BookOpenText, "BookOpen");
export const Briefcase = icon(PhBriefcase, "Briefcase");
export const Calculator = icon(PhCalculator, "Calculator");
export const Camera = icon(PhCamera, "Camera");
export const Car = icon(PhCar, "Car");
export const Check = icon(PhCheck, "Check", "bold");
export const CheckCircle2 = icon(CheckCircle, "CheckCircle2");
export const ChevronDown = icon(CaretDown, "ChevronDown", "bold");
export const ChevronLeft = icon(CaretLeft, "ChevronLeft", "bold");
export const ChevronRight = icon(CaretRight, "ChevronRight", "bold");
export const ClipboardList = icon(PhClipboardText, "ClipboardList");
export const ClipboardText = icon(PhClipboardText, "ClipboardText");
export const Cloud = icon(PhCloud, "Cloud");
export const CloudAlert = icon(CloudWarning, "CloudAlert");
export const CloudOff = icon(CloudSlash, "CloudOff");
export const CloudUpload = icon(CloudArrowUp, "CloudUpload");
export const Compass = icon(PhCompass, "Compass");
export const Copy = icon(PhCopy, "Copy");
export const Cube = icon(PhCube, "Cube");
export const DoorOpen = icon(PhDoorOpen, "DoorOpen");
export const Download = icon(DownloadSimple, "Download");
export const DraftingCompass = icon(CompassTool, "DraftingCompass");
export const Drop = icon(PhDrop, "Drop");
export const Edit3 = icon(PencilSimpleLine, "Edit3");
export const ExternalLink = icon(ArrowSquareOut, "ExternalLink");
export const Eye = icon(PhEye, "Eye");
export const FileText = icon(PhFileText, "FileText");
export const FileUp = icon(FileArrowUp, "FileUp");
export const FileXls = icon(PhFileXls, "FileXls");
export const FolderOpen = icon(PhFolderOpen, "FolderOpen");
export const FolderPlus = icon(PhFolderPlus, "FolderPlus");
export const Footprints = icon(PhFootprints, "Footprints");
export const HardDrive = icon(PhHardDrive, "HardDrive");
export const Home = icon(HouseLine, "Home");
export const IdCard = icon(IdentificationCard, "IdCard");
export const ImageDown = icon(ImageSquare, "ImageDown");
export const ImageUp = icon(ImageSquare, "ImageUp");
export const Images = icon(PhImages, "Images");
export const Info = icon(PhInfo, "Info");
export const KeyRound = icon(Key, "KeyRound");
export const Lightning = icon(PhLightning, "Lightning");
export const LineSegments = icon(PhLineSegments, "LineSegments");
export const ListFilter = icon(FunnelSimple, "ListFilter");
export const LoaderCircle = icon(CircleNotch, "LoaderCircle", "bold");
export const Lock = icon(PhLock, "Lock");
export const LogOut = icon(SignOut, "LogOut");
export const Mail = icon(EnvelopeSimple, "Mail");
export const MessageSquare = icon(ChatText, "MessageSquare");
export const Mic = icon(Microphone, "Mic");
export const Minus = icon(PhMinus, "Minus", "bold");
export const Moon = icon(PhMoon, "Moon");
export const MoreHorizontal = icon(DotsThree, "MoreHorizontal", "bold");
export const MoveUpRight = icon(PhArrowUpRight, "MoveUpRight");
export const Network = icon(TreeStructure, "Network");
export const NotebookPen = icon(NotePencil, "NotebookPen");
export const PaintRoller = icon(PhPaintRoller, "PaintRoller");
export const Plus = icon(PhPlus, "Plus", "bold");
export const Printer = icon(PhPrinter, "Printer");
export const RefreshCw = icon(ArrowsClockwise, "RefreshCw");
export const RotateCcw = icon(ArrowCounterClockwise, "RotateCcw");
export const Ruler = icon(PhRuler, "Ruler");
export const Save = icon(FloppyDisk, "Save");
export const Search = icon(MagnifyingGlass, "Search");
export const Send = icon(PaperPlaneRight, "Send");
export const ShieldCheck = icon(PhShieldCheck, "ShieldCheck");
export const ShowerHead = icon(Shower, "ShowerHead");
export const SlidersHorizontal = icon(PhSlidersHorizontal, "SlidersHorizontal");
export const Sparkles = icon(Sparkle, "Sparkles");
export const Square = icon(PhSquare, "Square");
export const Star = icon(PhStar, "Star");
export const Sun = icon(PhSun, "Sun");
export const Trash2 = icon(Trash, "Trash2");
export const Upload = icon(UploadSimple, "Upload");
export const UserRound = icon(User, "UserRound");
export const Wall = icon(PhWall, "Wall");
export const Waves = icon(PhWaves, "Waves");
export const Wifi = icon(WifiHigh, "Wifi");
export const WifiOff = icon(WifiSlash, "WifiOff");
export const X = icon(PhX, "X", "bold");
export const XCircle = icon(PhXCircle, "XCircle");
