import {Sparkles,Star,Heart,Settings2,Settings,SlidersVertical,KeyRound,Link,Cloud,RefreshCw,ImagePlus,ArrowRight,ArrowDown,Calendar,EllipsisVertical,Clock3,Eye,ScanFace,CircleCheck,Shirt,ShoppingBag,UserRound,Scan,Plus,Camera,Images,Check,ChevronRight,ChevronDown,ChevronLeft,X,Rotate3d,Bookmark,BookmarkPlus,Columns2,SlidersHorizontal,ScanLine,Trash2,Pencil,Download,Upload,ArrowLeft,Footprints,PersonStanding,Move3d,RotateCcw,Expand,Ruler,Search,ArrowUpRight,FlipHorizontal2,Undo2,Ellipsis,Layers,FolderHeart,PackageCheck,Tag,GalleryHorizontal,ShoppingCart,CloudOff,Archive,Save,ScanText} from 'lucide'
const icons={Sparkles,Star,Heart,Settings2,Settings,SlidersVertical,KeyRound,Link,Cloud,RefreshCw,ImagePlus,ArrowRight,ArrowDown,Calendar,EllipsisVertical,Clock3,Eye,ScanFace,CircleCheck,Shirt,ShoppingBag,UserRound,Scan,Plus,Camera,Images,Check,ChevronRight,ChevronDown,ChevronLeft,X,Rotate3d,Bookmark,BookmarkPlus,Columns2,SlidersHorizontal,ScanLine,Trash2,Pencil,Download,Upload,ArrowLeft,Footprints,PersonStanding,Move3d,RotateCcw,Expand,Ruler,Search,ArrowUpRight,FlipHorizontal2,Undo2,Ellipsis,Layers,FolderHeart,PackageCheck,Tag,GalleryHorizontal,ShoppingCart,CloudOff,Archive,Save,ScanText}
export function icon(k,size=21){
 if(!k)return ''
 const def=icons[k]
 return '<svg viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round">'+def[2].map(([tag,a])=>'<'+tag+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
}

