/**
 * Icon — drop-in replacement for `Feather` from @expo/vector-icons that draws
 * the equivalent Phosphor icon (phosphor-react-native).
 *
 * Usage (same API as Feather):
 *   import Icon from '../components/Icon';
 *   <Icon name="check" size={18} color={colors.primary} />
 *
 * Extra (optional) props:
 *   - weight: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone'
 *             (default 'regular' — line icons)
 *   - duotone: boolean shortcut for weight="duotone" (highlight icons / tiles)
 *   - duotoneColor / duotoneOpacity: forwarded to Phosphor
 *
 * Unmapped names fall back to Feather (with a dev warning) so nothing renders blank.
 *
 * Icons are imported one by one from `phosphor-react-native/src/icons/*` instead of
 * the package root so the bundle only carries the ~120 icons the app uses (the root
 * index pulls in all ~1500).
 */
import React from 'react';
import { Feather } from '@expo/vector-icons';

import { PulseIcon } from 'phosphor-react-native/src/icons/Pulse';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { WarningOctagonIcon } from 'phosphor-react-native/src/icons/WarningOctagon';
import { WarningIcon } from 'phosphor-react-native/src/icons/Warning';
import { TextAlignJustifyIcon } from 'phosphor-react-native/src/icons/TextAlignJustify';
import { AnchorIcon } from 'phosphor-react-native/src/icons/Anchor';
import { ArchiveIcon } from 'phosphor-react-native/src/icons/Archive';
import { ArrowDownIcon } from 'phosphor-react-native/src/icons/ArrowDown';
import { ArrowCircleDownIcon } from 'phosphor-react-native/src/icons/ArrowCircleDown';
import { ArrowDownRightIcon } from 'phosphor-react-native/src/icons/ArrowDownRight';
import { ArrowLeftIcon } from 'phosphor-react-native/src/icons/ArrowLeft';
import { ArrowRightIcon } from 'phosphor-react-native/src/icons/ArrowRight';
import { ArrowCircleRightIcon } from 'phosphor-react-native/src/icons/ArrowCircleRight';
import { ArrowUpIcon } from 'phosphor-react-native/src/icons/ArrowUp';
import { ArrowCircleUpIcon } from 'phosphor-react-native/src/icons/ArrowCircleUp';
import { ArrowUpRightIcon } from 'phosphor-react-native/src/icons/ArrowUpRight';
import { MedalIcon } from 'phosphor-react-native/src/icons/Medal';
import { MinusCircleIcon } from 'phosphor-react-native/src/icons/MinusCircle';
import { ChartBarIcon } from 'phosphor-react-native/src/icons/ChartBar';
import { BellIcon } from 'phosphor-react-native/src/icons/Bell';
import { BookOpenIcon } from 'phosphor-react-native/src/icons/BookOpen';
import { PackageIcon } from 'phosphor-react-native/src/icons/Package';
import { BriefcaseIcon } from 'phosphor-react-native/src/icons/Briefcase';
import { CalendarBlankIcon } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CameraIcon } from 'phosphor-react-native/src/icons/Camera';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { CheckSquareIcon } from 'phosphor-react-native/src/icons/CheckSquare';
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown';
import { CaretLeftIcon } from 'phosphor-react-native/src/icons/CaretLeft';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { CaretUpIcon } from 'phosphor-react-native/src/icons/CaretUp';
import { CaretDoubleLeftIcon } from 'phosphor-react-native/src/icons/CaretDoubleLeft';
import { CaretDoubleRightIcon } from 'phosphor-react-native/src/icons/CaretDoubleRight';
import { GoogleChromeLogoIcon } from 'phosphor-react-native/src/icons/GoogleChromeLogo';
import { CircleIcon } from 'phosphor-react-native/src/icons/Circle';
import { ClipboardTextIcon } from 'phosphor-react-native/src/icons/ClipboardText';
import { ClockIcon } from 'phosphor-react-native/src/icons/Clock';
import { CoffeeIcon } from 'phosphor-react-native/src/icons/Coffee';
import { CompassIcon } from 'phosphor-react-native/src/icons/Compass';
import { CopyIcon } from 'phosphor-react-native/src/icons/Copy';
import { CpuIcon } from 'phosphor-react-native/src/icons/Cpu';
import { CreditCardIcon } from 'phosphor-react-native/src/icons/CreditCard';
import { BackspaceIcon } from 'phosphor-react-native/src/icons/Backspace';
import { CurrencyDollarIcon } from 'phosphor-react-native/src/icons/CurrencyDollar';
import { DownloadSimpleIcon } from 'phosphor-react-native/src/icons/DownloadSimple';
import { DropIcon } from 'phosphor-react-native/src/icons/Drop';
import { PencilSimpleIcon } from 'phosphor-react-native/src/icons/PencilSimple';
import { PencilLineIcon } from 'phosphor-react-native/src/icons/PencilLine';
import { ArrowSquareOutIcon } from 'phosphor-react-native/src/icons/ArrowSquareOut';
import { EyeIcon } from 'phosphor-react-native/src/icons/Eye';
import { EyeSlashIcon } from 'phosphor-react-native/src/icons/EyeSlash';
import { FeatherIcon } from 'phosphor-react-native/src/icons/Feather';
import { FileIcon } from 'phosphor-react-native/src/icons/File';
import { FileTextIcon } from 'phosphor-react-native/src/icons/FileText';
import { FunnelIcon } from 'phosphor-react-native/src/icons/Funnel';
import { FolderIcon } from 'phosphor-react-native/src/icons/Folder';
import { FolderPlusIcon } from 'phosphor-react-native/src/icons/FolderPlus';
import { GiftIcon } from 'phosphor-react-native/src/icons/Gift';
import { GlobeIcon } from 'phosphor-react-native/src/icons/Globe';
import { SquaresFourIcon } from 'phosphor-react-native/src/icons/SquaresFour';
import { QuestionIcon } from 'phosphor-react-native/src/icons/Question';
import { HouseIcon } from 'phosphor-react-native/src/icons/House';
import { ImageIcon } from 'phosphor-react-native/src/icons/Image';
import { TrayIcon } from 'phosphor-react-native/src/icons/Tray';
import { InfoIcon } from 'phosphor-react-native/src/icons/Info';
import { TextItalicIcon } from 'phosphor-react-native/src/icons/TextItalic';
import { KeyIcon } from 'phosphor-react-native/src/icons/Key';
import { StackIcon } from 'phosphor-react-native/src/icons/Stack';
import { LayoutIcon } from 'phosphor-react-native/src/icons/Layout';
import { LinkIcon } from 'phosphor-react-native/src/icons/Link';
import { ListBulletsIcon } from 'phosphor-react-native/src/icons/ListBullets';
import { ListIcon } from 'phosphor-react-native/src/icons/List';
import { CircleNotchIcon } from 'phosphor-react-native/src/icons/CircleNotch';
import { LockIcon } from 'phosphor-react-native/src/icons/Lock';
import { SignOutIcon } from 'phosphor-react-native/src/icons/SignOut';
import { EnvelopeSimpleIcon } from 'phosphor-react-native/src/icons/EnvelopeSimple';
import { ChatCircleIcon } from 'phosphor-react-native/src/icons/ChatCircle';
import { ChatCenteredTextIcon } from 'phosphor-react-native/src/icons/ChatCenteredText';
import { MinusIcon } from 'phosphor-react-native/src/icons/Minus';
import { MonitorIcon } from 'phosphor-react-native/src/icons/Monitor';
import { PercentIcon } from 'phosphor-react-native/src/icons/Percent';
import { ChartPieIcon } from 'phosphor-react-native/src/icons/ChartPie';
import { PlayIcon } from 'phosphor-react-native/src/icons/Play';
import { PlayCircleIcon } from 'phosphor-react-native/src/icons/PlayCircle';
import { PlusIcon } from 'phosphor-react-native/src/icons/Plus';
import { PlusCircleIcon } from 'phosphor-react-native/src/icons/PlusCircle';
import { PrinterIcon } from 'phosphor-react-native/src/icons/Printer';
import { BroadcastIcon } from 'phosphor-react-native/src/icons/Broadcast';
import { ArrowsClockwiseIcon } from 'phosphor-react-native/src/icons/ArrowsClockwise';
import { RepeatIcon } from 'phosphor-react-native/src/icons/Repeat';
import { ArrowCounterClockwiseIcon } from 'phosphor-react-native/src/icons/ArrowCounterClockwise';
import { FloppyDiskIcon } from 'phosphor-react-native/src/icons/FloppyDisk';
import { MagnifyingGlassIcon } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { PaperPlaneTiltIcon } from 'phosphor-react-native/src/icons/PaperPlaneTilt';
import { GearIcon } from 'phosphor-react-native/src/icons/Gear';
import { ShareNetworkIcon } from 'phosphor-react-native/src/icons/ShareNetwork';
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck';
import { ShoppingBagIcon } from 'phosphor-react-native/src/icons/ShoppingBag';
import { ShoppingCartIcon } from 'phosphor-react-native/src/icons/ShoppingCart';
import { SlidersHorizontalIcon } from 'phosphor-react-native/src/icons/SlidersHorizontal';
import { DeviceMobileIcon } from 'phosphor-react-native/src/icons/DeviceMobile';
import { SquareIcon } from 'phosphor-react-native/src/icons/Square';
import { StarIcon } from 'phosphor-react-native/src/icons/Star';
import { SunIcon } from 'phosphor-react-native/src/icons/Sun';
import { TagIcon } from 'phosphor-react-native/src/icons/Tag';
import { TargetIcon } from 'phosphor-react-native/src/icons/Target';
import { ThermometerIcon } from 'phosphor-react-native/src/icons/Thermometer';
import { WrenchIcon } from 'phosphor-react-native/src/icons/Wrench';
import { TrashIcon } from 'phosphor-react-native/src/icons/Trash';
import { TrendDownIcon } from 'phosphor-react-native/src/icons/TrendDown';
import { TrendUpIcon } from 'phosphor-react-native/src/icons/TrendUp';
import { TruckIcon } from 'phosphor-react-native/src/icons/Truck';
import { TextUnderlineIcon } from 'phosphor-react-native/src/icons/TextUnderline';
import { UploadSimpleIcon } from 'phosphor-react-native/src/icons/UploadSimple';
import { UserIcon } from 'phosphor-react-native/src/icons/User';
import { UsersIcon } from 'phosphor-react-native/src/icons/Users';
import { VideoCameraIcon } from 'phosphor-react-native/src/icons/VideoCamera';
import { SpeakerHighIcon } from 'phosphor-react-native/src/icons/SpeakerHigh';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { LightningIcon } from 'phosphor-react-native/src/icons/Lightning';
import { StorefrontIcon } from 'phosphor-react-native/src/icons/Storefront';
import { CalculatorIcon } from 'phosphor-react-native/src/icons/Calculator';
import { WhatsappLogoIcon } from 'phosphor-react-native/src/icons/WhatsappLogo';
import { ChefHatIcon } from 'phosphor-react-native/src/icons/ChefHat';
import { CookieIcon } from 'phosphor-react-native/src/icons/Cookie';
import { CakeIcon } from 'phosphor-react-native/src/icons/Cake';
import { ConfettiIcon } from 'phosphor-react-native/src/icons/Confetti';
import { HourglassMediumIcon } from 'phosphor-react-native/src/icons/HourglassMedium';

// Feather name → Phosphor component.
export const ICON_MAP = {
  activity: PulseIcon,
  'alert-circle': WarningCircleIcon,
  'alert-octagon': WarningOctagonIcon,
  'alert-triangle': WarningIcon,
  'align-justify': TextAlignJustifyIcon,
  anchor: AnchorIcon,
  archive: ArchiveIcon,
  'arrow-down': ArrowDownIcon,
  'arrow-down-circle': ArrowCircleDownIcon,
  'arrow-down-right': ArrowDownRightIcon,
  'arrow-left': ArrowLeftIcon,
  'arrow-right': ArrowRightIcon,
  'arrow-right-circle': ArrowCircleRightIcon,
  'arrow-up': ArrowUpIcon,
  'arrow-up-circle': ArrowCircleUpIcon,
  'arrow-up-right': ArrowUpRightIcon,
  award: MedalIcon,
  'bar-chart': ChartBarIcon,
  'bar-chart-2': ChartBarIcon,
  bell: BellIcon,
  'book-open': BookOpenIcon,
  box: PackageIcon,
  briefcase: BriefcaseIcon,
  calendar: CalendarBlankIcon,
  camera: CameraIcon,
  check: CheckIcon,
  'check-circle': CheckCircleIcon,
  'check-square': CheckSquareIcon,
  'chevron-down': CaretDownIcon,
  'chevron-left': CaretLeftIcon,
  'chevron-right': CaretRightIcon,
  'chevron-up': CaretUpIcon,
  'chevrons-left': CaretDoubleLeftIcon,
  'chevrons-right': CaretDoubleRightIcon,
  chrome: GoogleChromeLogoIcon,
  circle: CircleIcon,
  clipboard: ClipboardTextIcon,
  clock: ClockIcon,
  coffee: CoffeeIcon,
  compass: CompassIcon,
  copy: CopyIcon,
  cpu: CpuIcon,
  'credit-card': CreditCardIcon,
  delete: BackspaceIcon,
  'dollar-sign': CurrencyDollarIcon,
  download: DownloadSimpleIcon,
  droplet: DropIcon,
  'edit-2': PencilSimpleIcon,
  'edit-3': PencilLineIcon,
  edit: PencilSimpleIcon,
  'external-link': ArrowSquareOutIcon,
  eye: EyeIcon,
  'eye-off': EyeSlashIcon,
  feather: FeatherIcon,
  file: FileIcon,
  'file-text': FileTextIcon,
  filter: FunnelIcon,
  folder: FolderIcon,
  'folder-plus': FolderPlusIcon,
  gift: GiftIcon,
  globe: GlobeIcon,
  grid: SquaresFourIcon,
  'help-circle': QuestionIcon,
  home: HouseIcon,
  image: ImageIcon,
  inbox: TrayIcon,
  info: InfoIcon,
  italic: TextItalicIcon,
  key: KeyIcon,
  layers: StackIcon,
  layout: LayoutIcon,
  link: LinkIcon,
  list: ListBulletsIcon,
  loader: CircleNotchIcon,
  lock: LockIcon,
  'log-out': SignOutIcon,
  mail: EnvelopeSimpleIcon,
  menu: ListIcon,
  'message-circle': ChatCircleIcon,
  'message-square': ChatCenteredTextIcon,
  minus: MinusIcon,
  monitor: MonitorIcon,
  package: PackageIcon,
  percent: PercentIcon,
  'pie-chart': ChartPieIcon,
  play: PlayIcon,
  'play-circle': PlayCircleIcon,
  plus: PlusIcon,
  'plus-circle': PlusCircleIcon,
  'minus-circle': MinusCircleIcon,
  printer: PrinterIcon,
  radio: BroadcastIcon,
  'refresh-cw': ArrowsClockwiseIcon,
  repeat: RepeatIcon,
  'rotate-ccw': ArrowCounterClockwiseIcon,
  save: FloppyDiskIcon,
  search: MagnifyingGlassIcon,
  send: PaperPlaneTiltIcon,
  settings: GearIcon,
  'share-2': ShareNetworkIcon,
  shield: ShieldCheckIcon,
  'shopping-bag': ShoppingBagIcon,
  'shopping-cart': ShoppingCartIcon,
  sliders: SlidersHorizontalIcon,
  smartphone: DeviceMobileIcon,
  square: SquareIcon,
  star: StarIcon,
  sun: SunIcon,
  tag: TagIcon,
  target: TargetIcon,
  thermometer: ThermometerIcon,
  tool: WrenchIcon,
  'trash-2': TrashIcon,
  trash: TrashIcon,
  'trending-down': TrendDownIcon,
  'trending-up': TrendUpIcon,
  truck: TruckIcon,
  underline: TextUnderlineIcon,
  upload: UploadSimpleIcon,
  user: UserIcon,
  users: UsersIcon,
  video: VideoCameraIcon,
  volume: SpeakerHighIcon,
  'volume-2': SpeakerHighIcon,
  x: XIcon,
  'x-circle': XCircleIcon,
  'x-octagon': XCircleIcon,
  zap: LightningIcon,
  // Extra names (not Feather) for new screens — Phosphor-only glyphs.
  storefront: StorefrontIcon,
  calculator: CalculatorIcon,
  whatsapp: WhatsappLogoIcon,
  'chef-hat': ChefHatIcon,
  cookie: CookieIcon,
  cake: CakeIcon,
  confetti: ConfettiIcon,
  hourglass: HourglassMediumIcon,
};

const warned = new Set();

export default function Icon({
  name,
  size = 12,
  color = '#000',
  style,
  weight,
  duotone = false,
  duotoneColor,
  duotoneOpacity,
  ...rest
}) {
  const Cmp = ICON_MAP[name];
  if (!Cmp) {
    if (typeof __DEV__ !== 'undefined' && __DEV__ && !warned.has(name)) {
      warned.add(name);
      // eslint-disable-next-line no-console
      console.warn(`[Icon] "${name}" has no Phosphor mapping — falling back to Feather.`);
    }
    return <Feather name={name} size={size} color={color} style={style} {...rest} />;
  }
  return (
    <Cmp
      size={size}
      color={color}
      style={style}
      weight={weight || (duotone ? 'duotone' : 'regular')}
      duotoneColor={duotoneColor}
      duotoneOpacity={duotoneOpacity}
      {...rest}
    />
  );
}

// Lets code that did `const IconComp = cond ? MaterialCommunityIcons : Feather` keep working.
Icon.hasIcon = (name) => !!ICON_MAP[name];
