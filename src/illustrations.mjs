const cut=[
'M37 17 Q49 21 63 17 L82 25 Q87 27 89 34 L98 51 80 59 73 46 Q70 68 74 97 Q50 101 26 97 Q30 68 27 46 L20 59 2 51 11 32 Q13 27 18 25Z',
'M38 10 L62 10 81 18 Q85 19 86 27 L96 93 83 96 72 43 74 97 Q50 109 26 97 L28 43 17 96 4 93 14 27 Q15 19 19 18Z',
'M34 15 Q34 8 37 8 L63 8 Q66 8 66 15 L81 21 Q86 23 87 31 L96 94 83 97 73 54 75 96 Q50 100 25 96 L27 54 17 97 4 94 13 31 Q14 23 19 21Z',
'M29 5 Q50 7 71 5 L75 24 80 109 54 110 50 40 46 110 20 109 25 24Z',
'M21 22 Q50 25 79 22 L86 90 54 92 50 56 46 92 14 90Z',
'M9 48 Q12 43 15 48 Q22 55 34 51 L45 41 Q49 37 53 43 Q66 60 85 63 Q97 65 96 77 Q81 84 6 80 Q3 74 7 66Z',
'M36 26 V17 Q36 4 50 4 Q64 4 64 17 V26 H58 V17 Q58 11 50 11 Q42 11 42 17 V26Z M14 62 Q14 18 50 18 Q86 18 86 62 L89 94 Q89 107 74 107 H26 Q11 107 11 94Z']
const panel=[
'M35 17 Q50 39 65 17 M34 18 Q50 45 66 18 M14 28 Q26 35 27 46 M86 28 Q74 35 73 46 M5 48 L22 56 M95 48 L78 56 M26 94 Q50 98 74 94',
'M37 10 L50 20 39 32 31 14 M63 10 L50 20 61 32 69 14 M48 22 V102 M52 22 V102 M27 44 Q27 26 20 19 M73 44 Q73 26 80 19 M57 38 H69 V50 L63 53 57 50Z M5 86 L18 89 M95 86 L82 89',
'M33 13 L43 25 50 19 57 25 67 13 M49 19 V97 M51 19 V97 M26 90 Q50 94 74 90 M32 33 H46 V50 L39 53 32 50Z M54 33 H68 V50 L61 53 54 50Z M32 37 H46 M54 37 H68 M27 78 L37 65 M73 78 L63 65 M5 87 L18 90 M95 87 L82 90',
'M28 12 Q50 14 72 12 M48 14 V34 Q55 32 55 24 V14 M26 27 Q36 25 38 13 M74 27 Q64 25 62 13 M22 106 L46 107 M54 107 L80 106 M29 17 L24 104 M71 17 L76 104',
'M20 29 Q50 32 80 29 M48 31 V51 Q54 49 54 41 V31 M20 44 L34 31 M80 44 L66 31 M15 86 L46 88 M54 88 L85 86 M20 50 H39 V73 H18Z M80 50 H61 V73 H82Z M20 56 H39 M80 56 H61',
'M6 71 Q68 76 96 70 M11 56 Q27 56 32 73 M25 53 L46 70 63 55 M34 51 L47 64 59 52 M13 67 L25 68 M64 72 Q72 62 92 67',
'M20 61 Q20 25 50 25 Q80 25 80 61 M25 64 Q50 59 75 64 L78 96 Q50 101 22 96Z M25 71 H75 M65 71 V80 M38 45 H62 V52 H38Z']
let serial=0
export function art(g){
 if(g.cover)return `<img class="product" src="${g.cover}" alt="">`
 if(!g.recognized&&g.images[0])return `<img src="${g.images[0]}" alt="">`
 const i=g.cat,t='fabric'+serial++,color=g.color
 if(i>=7){
  const accessory=[
   '<path d="M10 64Q7 21 47 20Q82 20 84 61L99 74Q86 87 62 77L38 70Q23 71 10 64Z"/><path d="M10 64Q50 52 84 61L39 70M47 20Q29 27 29 60M47 20Q67 29 65 58M43 20Q47 14 51 20" fill="none"/><path d="M39 70L84 61L99 74Q86 87 62 77Z" fill="#0002"/>',
   '<rect x="35" y="3" width="30" height="106" rx="7"/><path d="M40 7V105M60 7V105" fill="none" stroke-dasharray="2 3"/><rect x="76" y="51" width="5" height="10" rx="1"/><circle cx="50" cy="56" r="28"/><circle cx="50" cy="56" r="23" fill="#fffdf6"/><path d="M50 36v4M50 72v4M30 56h4M66 56h4M39 48L50 56 65 44" fill="none" stroke-width="2.5"/>',
   '<path d="M50 89C16 68 -4 10 50 10S84 68 50 89Z" fill="none" stroke-width="5"/><path d="M50 89C16 68 -4 10 50 10S84 68 50 89Z" fill="none" stroke="currentColor" stroke-width="3.8" stroke-dasharray="3 1"/><circle cx="50" cy="89" r="4"/><path d="M50 91L59 100 50 111 41 100Z"/><path d="M50 93V108L43 100Z" fill="#fff6" stroke="none"/>'
  ][i-7]
  return `<svg class="sketch" viewBox="-5 -3 110 122" aria-hidden="true" style="color:${color}" fill="currentColor" stroke="#342a2088" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">${accessory}</svg>`
 }
 if(i===6&&g.bagType&&g.bagType!=='双肩包'){
  const carry=['手提包','托特包'].includes(g.bagType)
  return `<svg class="sketch" viewBox="-5 -3 110 122" aria-hidden="true">
  <defs><linearGradient id="${t}" x1="0" x2=".25" y1="0" y2="1"><stop stop-color="#fff" stop-opacity=".17"/><stop offset="1" stop-color="#261810" stop-opacity=".2"/></linearGradient></defs>
  <path d="${carry?'M29 55 V37 C29 4 71 4 71 37 V55':'M10 64 Q9 37 57 12 C87 -3 90 37 90 68'}" stroke="${color}" stroke-width="6" fill="none"/>
  <rect x="7" y="49" width="86" height="55" rx="10" fill="${color}" stroke="#211c162a"/>
  <rect x="7" y="49" width="86" height="55" rx="10" fill="url(#${t})"/>
  <path d="M8 59 V71 Q50 89 92 71 V59" fill="${color}" stroke="#0003"/>
  <rect x="44" y="73" width="12" height="9" rx="2" fill="#cfb184" stroke="#58483580"/>
  <path d="M13 93 Q13 98 18 98 H82 Q87 98 87 93" stroke="#fff6" stroke-dasharray="2 2" fill="none"/></svg>`
 }
 const buttons=i===1||i===2?Array.from({length:6},(_,j)=>`<circle cx="50" cy="${26+12*j}" r="1.18" fill="#23180e87" stroke="#fff7" stroke-width=".4"/>`).join(''):''
 return `<svg class="sketch" viewBox="-5 -3 110 122" aria-hidden="true">
 <defs>
 <linearGradient id="${t}"><stop stop-color="#15100a" stop-opacity=".19"/><stop offset=".11" stop-color="#fff" stop-opacity=".24"/><stop offset=".236" stop-color="#080604" stop-opacity=".23"/><stop offset=".32" stop-color="#342616" stop-opacity=".03"/><stop offset=".41" stop-color="#fff" stop-opacity=".12"/><stop offset=".52" stop-color="#211c10" stop-opacity=".06"/><stop offset=".64" stop-color="#fff" stop-opacity=".08"/><stop offset=".76" stop-color="#130e08" stop-opacity=".22"/><stop offset=".86" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#1c130e" stop-opacity=".15"/></linearGradient>
 <clipPath id="${t}c"><path d="${cut[i]}"/></clipPath></defs>
 <path d="${cut[i]}" fill="${color}" stroke="#31231633" stroke-width=".7"/>
 <g clip-path="url(#${t}c)"><path d="${cut[i]}" fill="url(#${t})"/>
 ${i<5?'<path d="M25 114L35 48 31 103M40 114L46 37 43 110M52 120L58 57 55 114M62 110L65 39 72 108M10 93L23 41 10 72M81 68L88 38 91 90" fill="#251e1610"/><path d="M37 100L39 59 42 100 M64 102L59 51 59 102M16 94L20 48 13 91" fill="#ffffff1a"/>':''}
 ${i===0?'<path d="M37 17 Q50 38 63 17Z" fill="#32291e5c"/>':''}
 ${i===5?'<path d="M4 71 Q63 75 97 70V84H3Z" fill="#b0916d"/><path d="M41 48l10 -3 m-5 7l10 -4 m-4 8l8 -4" stroke="#858179" stroke-width="2"/>':''}
 <path d="${panel[i]}" fill="none" stroke="#20190e55" stroke-width=".85"/>
 <path d="${panel[i]}" transform="translate(0 1)" fill="none" stroke="#fff6" stroke-width=".55"/>${buttons}</g></svg>`
}
export const dressForm=`<svg class="formArt" viewBox="0 0 190 200" aria-hidden="true">
 <defs><linearGradient id="linen"><stop stop-color="#8f8070"/><stop offset=".18" stop-color="#e4d8c6"/><stop offset=".43" stop-color="#f8eee0"/><stop offset=".7" stop-color="#dbcab4"/><stop offset="1" stop-color="#8d7962"/></linearGradient><linearGradient id="metal"><stop stop-color="#332d25"/><stop offset=".35" stop-color="#c7ae86"/><stop offset=".7" stop-color="#60472f"/><stop offset="1" stop-color="#2b2118"/></linearGradient></defs>
 <ellipse cx="98" cy="191" rx="52" ry="4" fill="#5a45291c"/>
 <path d="M92 137 H99 V185L125 190H65L92 185Z" fill="url(#metal)"/>
 <path fill="url(#linen)" d="M83 27Q83 37 76 40L52 48Q45 51 48 63L56 90Q69 112 60 132Q54 146 55 159 Q93 166 135 159 Q134 145 130 132 Q121 112 134 90L142 63Q145 51 138 48L114 40Q107 37 107 27Z"/>
 <path fill="none" stroke="#856b4a8c" stroke-width=".9" d="M95 35V162M75 41Q94 57 115 41M67 45Q78 67 74 87T73 116L68 160 M123 45 Q112 67 116 87 T117 116L122 160 M61 118 Q95 124 129 118 M56 89 Q95 96 134 89"/>
 <path d="M81 27H109V34H81Z M90 25V20Q82 9 95 7Q108 9 100 20V25Z" fill="url(#metal)"/>
 <path d="M49 54Q70 55 56 90 M141 54Q120 55 134 90" fill="#66462752" stroke="#7c674f" stroke-width="1.5"/></svg>`
