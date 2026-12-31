import{C as e,O as t,a as n,b as r,c as i,f as a,i as o,l as s,n as c,o as l,p as u,r as d,u as f,w as p,y as m}from"./index-D6Ka-nCZ.js";import{t as h}from"./createLucideIcon-BlNxUpIX.js";import{f as g}from"./eventData-BjkjLI59.js";import{t as _}from"./phone-D-8YISu3.js";var v=h(`facebook`,[[`path`,{d:`M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z`,key:`1jg4f8`}]]),y=h(`instagram`,[[`rect`,{width:`20`,height:`20`,x:`2`,y:`2`,rx:`5`,ry:`5`,key:`2e1cvw`}],[`path`,{d:`M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z`,key:`9exkf1`}],[`line`,{x1:`17.5`,x2:`17.51`,y1:`6.5`,y2:`6.5`,key:`r4j83e`}]]),b=h(`linkedin`,[[`path`,{d:`M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z`,key:`c2jq9f`}],[`rect`,{width:`4`,height:`12`,x:`2`,y:`9`,key:`mk3on5`}],[`circle`,{cx:`4`,cy:`4`,r:`2`,key:`bt5ra8`}]]),x=h(`mail`,[[`path`,{d:`m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7`,key:`132q7q`}],[`rect`,{x:`2`,y:`4`,width:`20`,height:`16`,rx:`2`,key:`izxlao`}]]),S=h(`youtube`,[[`path`,{d:`M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17`,key:`1q2vi4`}],[`path`,{d:`m10 15 5-3-5-3z`,key:`1jp15x`}]]),C=p((t=>{function n(e){if(!e||typeof window>`u`)return;let t=document.createElement(`style`);return t.setAttribute(`type`,`text/css`),t.innerHTML=e,document.head.appendChild(t),e}Object.defineProperty(t,`__esModule`,{value:!0});var r=e();function i(e){return e&&typeof e==`object`&&`default`in e?e:{default:e}}var a=i(r);n(`.rfm-marquee-container {
  overflow-x: hidden;
  display: flex;
  flex-direction: row;
  position: relative;
  width: var(--width);
  transform: var(--transform);
}
.rfm-marquee-container:hover div {
  animation-play-state: var(--pause-on-hover);
}
.rfm-marquee-container:active div {
  animation-play-state: var(--pause-on-click);
}

.rfm-overlay {
  position: absolute;
  width: 100%;
  height: 100%;
}
.rfm-overlay::before, .rfm-overlay::after {
  background: linear-gradient(to right, var(--gradient-color), rgba(255, 255, 255, 0));
  content: "";
  height: 100%;
  position: absolute;
  width: var(--gradient-width);
  z-index: 2;
  pointer-events: none;
  touch-action: none;
}
.rfm-overlay::after {
  right: 0;
  top: 0;
  transform: rotateZ(180deg);
}
.rfm-overlay::before {
  left: 0;
  top: 0;
}

.rfm-marquee {
  flex: 0 0 auto;
  min-width: var(--min-width);
  z-index: 1;
  display: flex;
  flex-direction: row;
  align-items: center;
  animation: scroll var(--duration) linear var(--delay) var(--iteration-count);
  animation-play-state: var(--play);
  animation-delay: var(--delay);
  animation-direction: var(--direction);
}
@keyframes scroll {
  0% {
    transform: translateX(0%);
  }
  100% {
    transform: translateX(-100%);
  }
}

.rfm-initial-child-container {
  flex: 0 0 auto;
  display: flex;
  min-width: auto;
  flex-direction: row;
  align-items: center;
}

.rfm-child {
  transform: var(--transform);
}`),t.default=r.forwardRef(function({style:e={},className:t=``,autoFill:n=!1,play:i=!0,pauseOnHover:o=!1,pauseOnClick:s=!1,direction:c=`left`,speed:l=50,delay:u=0,loop:d=0,gradient:f=!1,gradientColor:p=`white`,gradientWidth:m=200,onFinish:h,onCycleComplete:g,onMount:_,children:v},y){let[b,x]=r.useState(0),[S,C]=r.useState(0),[w,T]=r.useState(1),[E,D]=r.useState(!1),O=r.useRef(null),k=y||O,A=r.useRef(null),j=r.useCallback(()=>{if(A.current&&k.current){let e=k.current.getBoundingClientRect(),t=A.current.getBoundingClientRect(),r=e.width,i=t.width;(c===`up`||c===`down`)&&(r=e.height,i=t.height),T(n&&r&&i&&i<r?Math.ceil(r/i):1),x(r),C(i)}},[n,k,c]);r.useEffect(()=>{if(E&&(j(),A.current&&k.current)){let e=new ResizeObserver(()=>j());return e.observe(k.current),e.observe(A.current),()=>{e&&e.disconnect()}}},[j,k,E]),r.useEffect(()=>{j()},[j,v]),r.useEffect(()=>{D(!0)},[]),r.useEffect(()=>{typeof _==`function`&&_()},[]);let M=r.useMemo(()=>n?S*w/l:S<b?b/l:S/l,[n,b,S,w,l]),N=r.useMemo(()=>Object.assign(Object.assign({},e),{"--pause-on-hover":!i||o?`paused`:`running`,"--pause-on-click":!i||o&&!s||s?`paused`:`running`,"--width":c===`up`||c===`down`?`100vh`:`100%`,"--transform":c===`up`?`rotate(-90deg)`:c===`down`?`rotate(90deg)`:`none`}),[e,i,o,s,c]),P=r.useMemo(()=>({"--gradient-color":p,"--gradient-width":typeof m==`number`?`${m}px`:m}),[p,m]),F=r.useMemo(()=>({"--play":i?`running`:`paused`,"--direction":c===`left`?`normal`:`reverse`,"--duration":`${M}s`,"--delay":`${u}s`,"--iteration-count":d?`${d}`:`infinite`,"--min-width":n?`auto`:`100%`}),[i,c,M,u,d,n]),I=r.useMemo(()=>({"--transform":c===`up`?`rotate(90deg)`:c===`down`?`rotate(-90deg)`:`none`}),[c]),L=r.useCallback(e=>[...Array(Number.isFinite(e)&&e>=0?e:0)].map((e,t)=>a.default.createElement(r.Fragment,{key:t},r.Children.map(v,e=>a.default.createElement(`div`,{style:I,className:`rfm-child`},e)))),[I,v]);return E?a.default.createElement(`div`,{ref:k,style:N,className:`rfm-marquee-container `+t},f&&a.default.createElement(`div`,{style:P,className:`rfm-overlay`}),a.default.createElement(`div`,{className:`rfm-marquee`,style:F,onAnimationIteration:g,onAnimationEnd:h},a.default.createElement(`div`,{className:`rfm-initial-child-container`,ref:A},r.Children.map(v,e=>a.default.createElement(`div`,{style:I,className:`rfm-child`},e))),L(w-1)),a.default.createElement(`div`,{className:`rfm-marquee`,style:F},L(w))):null})})),w=e(),T=u(),E=`E:/Projects/Dhruva Website/Dhruva Website V2 2027/frontend/src/components/SectionBackground.jsx`,D=({bgKey:e,fallbackKey:t,mobileBgKey:n,config:r,fallbackGradient:a=`bg-[#14050E]`,overlayOpacity:c=``,className:u=``})=>{let{isMobile:p}=d(),[m,h]=(0,w.useState)({}),g=n||(e?`${e}_mobile`:null),_=t?`${t}_mobile`:null,v=``,y=``;if(p){let n=r&&g&&r[g]&&String(r[g]).trim()||g&&o[g]||``,i=r&&_&&r[_]&&String(r[_]).trim()||_&&o[_]||``,a=r&&e&&r[e]&&String(r[e]).trim()||e&&o[e]||``,s=r&&t&&r[t]&&String(r[t]).trim()||t&&o[t]||``;v=n||a,y=i||s}else v=r&&e&&r[e]&&String(r[e]).trim()||e&&o[e]||``,y=r&&t&&r[t]&&String(r[t]).trim()||t&&o[t]||``;let b=!m[v]&&!i(v)&&v?v:!m[y]&&!i(y)&&y?y:``,x=!!(b&&b.trim().length>0),S=e=>{f(e),h(t=>({...t,[e]:!0}))};if(!x)return(0,T.jsxDEV)(`div`,{className:`absolute inset-0 z-0 pointer-events-none overflow-hidden select-none ${u}`,style:{clipPath:`inset(0)`,WebkitClipPath:`inset(0)`},children:(0,T.jsxDEV)(`div`,{className:`fixed inset-0 w-full h-screen pointer-events-none ${a}`},void 0,!1,{fileName:E,lineNumber:91,columnNumber:17},void 0)},void 0,!1,{fileName:E,lineNumber:87,columnNumber:13},void 0);let C=l(b),D=s(b);return(0,T.jsxDEV)(`div`,{className:`absolute inset-0 z-0 pointer-events-none overflow-hidden select-none ${u}`,style:{clipPath:`inset(0)`,WebkitClipPath:`inset(0)`},children:(0,T.jsxDEV)(`div`,{className:`fixed inset-0 w-full h-screen pointer-events-none`,children:[D?(0,T.jsxDEV)(`video`,{src:C,autoPlay:!0,loop:!0,muted:!0,playsInline:!0,onError:()=>S(b),className:`w-full h-full object-cover object-center transition-opacity duration-700`},`${C}-${p?`m`:`d`}`,!1,{fileName:E,lineNumber:106,columnNumber:21},void 0):(0,T.jsxDEV)(`img`,{src:C,alt:`Section Background`,loading:`lazy`,onError:()=>S(b),className:`w-full h-full object-cover object-center transition-opacity duration-700`},`${C}-${p?`m`:`d`}`,!1,{fileName:E,lineNumber:117,columnNumber:21},void 0),c?(0,T.jsxDEV)(`div`,{className:`absolute inset-0 ${c}`},void 0,!1,{fileName:E,lineNumber:127,columnNumber:35},void 0):null]},void 0,!0,{fileName:E,lineNumber:104,columnNumber:13},void 0)},void 0,!1,{fileName:E,lineNumber:100,columnNumber:9},void 0)},O=t(C(),1),k=u(),A=`E:/Projects/Dhruva Website/Dhruva Website V2 2027/frontend/src/components/Footer.jsx`,j=O.default.default||O.default,M=()=>{let e=c(),{config:t,sponsors:i,clubs:o}=a();m();let s=r(),[u,d]=(0,w.useState)(window.innerWidth<768),[f,p]=(0,w.useState)(null),h=(e,t,n,r=null)=>{e.preventDefault(),s(t),setTimeout(()=>{let e=document.getElementById(n)||document.getElementById(`events`)||document.getElementById(`technical-events`);e&&e.scrollIntoView({behavior:`smooth`})},60)};(0,w.useEffect)(()=>{let e=()=>d(window.innerWidth<768);return window.addEventListener(`resize`,e),()=>window.removeEventListener(`resize`,e)},[]);let C=u&&t.footer_bg_video_mobile?t.footer_bg_video_mobile:t.footer_bg_video,T=t.contact_phones?t.contact_phones.split(`,`).map(e=>e.trim()):[t.contact_phone||`+91 12345 67890`];return(0,k.jsxDEV)(`footer`,{className:`relative text-white border-t border-[#D62C76]/25 overflow-hidden bg-gradient-to-b from-[#140610] via-[#081820] to-[#16050e]`,children:[(0,k.jsxDEV)(D,{bgKey:`footer_bg_video`,fallbackKey:`footer_bg`,config:t,fallbackGradient:`bg-gradient-to-b from-[#140610] via-[#081820] to-[#16050e]`,overlayOpacity:``},void 0,!1,{fileName:A,lineNumber:48,columnNumber:13},void 0),(0,k.jsxDEV)(`div`,{className:`relative z-10`,children:[i.length>0&&(0,k.jsxDEV)(`section`,{id:`sponsors`,className:`w-full max-w-7xl mx-auto px-4 md:px-6 py-8 sm:py-10`,children:[(0,k.jsxDEV)(`h3`,{className:`text-xl md:text-2xl font-bold text-center mb-5 sm:mb-6`,children:`Our Sponsors`},void 0,!1,{fileName:A,lineNumber:61,columnNumber:25},void 0),(0,k.jsxDEV)(`div`,{className:`space-y-6 sm:space-y-8`,children:[`Title`,`Platinum`,`Gold`,`Silver`,`Associate`].map(e=>{let t=i.filter(t=>t.tier===e||e===`Silver`&&!t.tier);return t.length===0?null:(0,k.jsxDEV)(`div`,{className:`flex flex-col items-center`,children:(0,k.jsxDEV)(`div`,{className:`flex flex-wrap justify-center items-center gap-4 sm:gap-6 md:gap-8`,children:t.map(e=>(0,k.jsxDEV)(`div`,{className:`group flex flex-col items-center`,children:[(0,k.jsxDEV)(`div`,{className:`
                    relative
                    w-16 h-16
                    sm:w-20 sm:h-20
                    md:w-24 md:h-24
                    lg:w-28 lg:h-28
                    flex items-center justify-center
                    bg-[#180715]/70
                    rounded-xl
                    p-2 sm:p-2.5
                    border border-[#D62C76]/20
                    shadow-md
                    backdrop-blur-sm
                    transition-all duration-300
                    group-hover:border-[#24BCE0]/50
                    group-hover:shadow-[0_0_20px_rgba(36,188,224,0.25)]
                  `,children:e.logo&&/\.(mp4|webm|ogg)$/i.test(e.logo)?(0,k.jsxDEV)(`video`,{src:l(e.logo),autoPlay:!0,loop:!0,muted:!0,playsInline:!0,className:`
                          w-full h-full object-contain
                          opacity-80
                          transition-all duration-300
                          group-hover:opacity-100
                          group-hover:scale-105
                        `},void 0,!1,{fileName:A,lineNumber:102,columnNumber:61},void 0):(0,k.jsxDEV)(n,{src:e.logo,alt:e.name,preset:`SPONSOR_LOGO`,width:112,height:112,className:`
                          w-full h-full object-contain
                          opacity-80
                          transition-all duration-300
                          group-hover:opacity-100
                          group-hover:scale-105
                        `},void 0,!1,{fileName:A,lineNumber:117,columnNumber:61},void 0)},void 0,!1,{fileName:A,lineNumber:83,columnNumber:53},void 0),(0,k.jsxDEV)(`div`,{className:`text-center mt-1.5`,children:(0,k.jsxDEV)(`p`,{className:`text-[10px] md:text-[11px] font-semibold text-white/90 uppercase tracking-wide`,children:e.name},void 0,!1,{fileName:A,lineNumber:136,columnNumber:57},void 0)},void 0,!1,{fileName:A,lineNumber:135,columnNumber:53},void 0)]},e._id,!0,{fileName:A,lineNumber:81,columnNumber:49},void 0))},void 0,!1,{fileName:A,lineNumber:78,columnNumber:41},void 0)},e,!1,{fileName:A,lineNumber:76,columnNumber:37},void 0)})},void 0,!1,{fileName:A,lineNumber:65,columnNumber:25},void 0)]},void 0,!0,{fileName:A,lineNumber:59,columnNumber:21},void 0),o.length>0&&(0,k.jsxDEV)(`section`,{className:`py-6 sm:py-8 ${e?`bg-transparent`:`bg-[#0e040c]/90`} border-y border-[#D62C76]/20`,children:[(0,k.jsxDEV)(`h3`,{className:`text-xl sm:text-2xl font-bold text-center mb-6`,children:`Our Clubs`},void 0,!1,{fileName:A,lineNumber:156,columnNumber:25},void 0),(0,k.jsxDEV)(j,{gradient:!1,speed:40,autoFill:!0,pauseOnHover:!0,children:o.map((e,t)=>(0,k.jsxDEV)(`div`,{className:`mx-4 sm:mx-6 md:mx-8 w-24 md:w-32 flex items-center justify-center hover:grayscale-0 transition-all opacity-100 hover:opacity-100`,children:(0,k.jsxDEV)(n,{src:e.logo,alt:e.name,preset:`SPONSOR_LOGO`,width:128,height:60,className:`h-10 md:h-12 w-full object-contain`},void 0,!1,{fileName:A,lineNumber:160,columnNumber:37},void 0)},e._id||t,!1,{fileName:A,lineNumber:159,columnNumber:33},void 0))},void 0,!1,{fileName:A,lineNumber:157,columnNumber:25},void 0)]},void 0,!0,{fileName:A,lineNumber:155,columnNumber:21},void 0),(0,k.jsxDEV)(`div`,{id:`contact`,className:`w-full max-w-full relative ${i.length>0||o.length>0?`border-t border-[#D62C76]/20`:``} pt-6 sm:pt-10 pb-6 overflow-hidden ${C?`bg-transparent`:`bg-gradient-to-b from-[#140610]/95 via-[#081820]/95 to-[#16050e]/95`}`,children:[C?(0,k.jsxDEV)(`div`,{className:`absolute inset-0 z-0`,children:/\.(mp4|webm|ogg)$/i.test(C)?(0,k.jsxDEV)(`video`,{src:l(C),autoPlay:!0,loop:!0,muted:!0,playsInline:!0,className:`w-full h-full object-cover`},C,!1,{fileName:A,lineNumber:180,columnNumber:33},void 0):(0,k.jsxDEV)(n,{src:C,alt:`Footer Background`,preset:`PAGE_BG`,className:`w-full h-full object-cover`},void 0,!1,{fileName:A,lineNumber:190,columnNumber:33},void 0)},void 0,!1,{fileName:A,lineNumber:178,columnNumber:25},void 0):(0,k.jsxDEV)(`div`,{className:`absolute inset-0 bg-[#140610]/40 z-0`},void 0,!1,{fileName:A,lineNumber:199,columnNumber:25},void 0),(0,k.jsxDEV)(`div`,{className:`relative z-10 max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-2 lg:grid-cols-5 gap-5 sm:gap-8 mb-6 sm:mb-8`,children:[(0,k.jsxDEV)(`div`,{className:`col-span-1`,children:[(0,k.jsxDEV)(`h2`,{className:`text-lg sm:text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#F2D10A] via-[#F47721] to-[#D62C76] mb-2 sm:mb-3`,children:[t.website_name||`DHRUVA`,` `,t.event_year||`2027`]},void 0,!0,{fileName:A,lineNumber:204,columnNumber:29},void 0),(0,k.jsxDEV)(`p`,{className:`text-xs sm:text-sm text-[#D8D4F0]/80 leading-relaxed`,children:`The ultimate technical, cultural, and science festival celebrating talent, innovation, and spirit.`},void 0,!1,{fileName:A,lineNumber:207,columnNumber:29},void 0)]},void 0,!0,{fileName:A,lineNumber:203,columnNumber:25},void 0),(0,k.jsxDEV)(`div`,{className:`col-span-1`,children:[(0,k.jsxDEV)(`h3`,{className:`text-sm sm:text-base font-semibold text-white mb-2 sm:mb-3`,children:`Quick Links`},void 0,!1,{fileName:A,lineNumber:213,columnNumber:29},void 0),(0,k.jsxDEV)(`ul`,{className:`space-y-1.5 text-xs sm:text-sm text-[#D8D4F0]/80`,children:[(0,k.jsxDEV)(`li`,{children:(0,k.jsxDEV)(`a`,{href:`/about`,onClick:e=>h(e,`/about`,`about`),className:`hover:text-[#F5A623] transition-colors cursor-pointer`,children:`About`},void 0,!1,{fileName:A,lineNumber:215,columnNumber:37},void 0)},void 0,!1,{fileName:A,lineNumber:215,columnNumber:33},void 0),(0,k.jsxDEV)(`li`,{children:(0,k.jsxDEV)(`a`,{href:`/events`,onClick:e=>h(e,`/events`,`events`),className:`hover:text-[#F5A623] transition-colors cursor-pointer`,children:`Events`},void 0,!1,{fileName:A,lineNumber:216,columnNumber:37},void 0)},void 0,!1,{fileName:A,lineNumber:216,columnNumber:33},void 0),(0,k.jsxDEV)(`li`,{children:(0,k.jsxDEV)(`a`,{href:`/events/technical`,onClick:e=>h(e,`/events/technical`,`events`,`Technical Fest`),className:`hover:text-[#F5A623] transition-colors cursor-pointer`,children:`Technical Fest`},void 0,!1,{fileName:A,lineNumber:217,columnNumber:37},void 0)},void 0,!1,{fileName:A,lineNumber:217,columnNumber:33},void 0),(0,k.jsxDEV)(`li`,{children:(0,k.jsxDEV)(`a`,{href:`/events/cultural`,onClick:e=>h(e,`/events/cultural`,`events`,`Cultural Fest`),className:`hover:text-[#F5A623] transition-colors cursor-pointer`,children:`Cultural Fest`},void 0,!1,{fileName:A,lineNumber:218,columnNumber:37},void 0)},void 0,!1,{fileName:A,lineNumber:218,columnNumber:33},void 0),(0,k.jsxDEV)(`li`,{children:(0,k.jsxDEV)(`a`,{href:`/events/non-technical`,onClick:e=>h(e,`/events/non-technical`,`events`,`Non Technical Fest`),className:`hover:text-[#F5A623] transition-colors cursor-pointer`,children:`Non-Technical Fest`},void 0,!1,{fileName:A,lineNumber:219,columnNumber:37},void 0)},void 0,!1,{fileName:A,lineNumber:219,columnNumber:33},void 0),(0,k.jsxDEV)(`li`,{children:(0,k.jsxDEV)(`a`,{href:`/passes`,onClick:e=>h(e,`/passes`,`passes`),className:`hover:text-[#F5A623] transition-colors cursor-pointer`,children:`Get Passes`},void 0,!1,{fileName:A,lineNumber:220,columnNumber:37},void 0)},void 0,!1,{fileName:A,lineNumber:220,columnNumber:33},void 0)]},void 0,!0,{fileName:A,lineNumber:214,columnNumber:29},void 0)]},void 0,!0,{fileName:A,lineNumber:212,columnNumber:25},void 0),(0,k.jsxDEV)(`div`,{className:`col-span-1`,children:[(0,k.jsxDEV)(`h3`,{className:`text-sm sm:text-base font-semibold text-white mb-2 sm:mb-3`,children:`Contact Us`},void 0,!1,{fileName:A,lineNumber:225,columnNumber:29},void 0),(0,k.jsxDEV)(`ul`,{className:`space-y-2 text-xs sm:text-sm text-[#D8D4F0]/80`,children:[(0,k.jsxDEV)(`li`,{className:`flex items-start gap-2`,children:[(0,k.jsxDEV)(g,{size:15,className:`text-[#F5A623] mt-0.5 shrink-0`},void 0,!1,{fileName:A,lineNumber:228,columnNumber:37},void 0),(0,k.jsxDEV)(`span`,{children:t.contact_address||`College Campus, India`},void 0,!1,{fileName:A,lineNumber:229,columnNumber:37},void 0)]},void 0,!0,{fileName:A,lineNumber:227,columnNumber:33},void 0),T.map((e,t)=>(0,k.jsxDEV)(`li`,{className:`flex items-center gap-2`,children:[(0,k.jsxDEV)(_,{size:15,className:`text-[#F5A623] shrink-0`},void 0,!1,{fileName:A,lineNumber:233,columnNumber:41},void 0),(0,k.jsxDEV)(`a`,{href:`tel:${e.replace(/\s+/g,``)}`,className:`hover:text-[#F5A623] transition-colors`,children:e},void 0,!1,{fileName:A,lineNumber:234,columnNumber:41},void 0)]},t,!0,{fileName:A,lineNumber:232,columnNumber:37},void 0)),(0,k.jsxDEV)(`li`,{className:`flex items-center gap-2`,children:[(0,k.jsxDEV)(x,{size:15,className:`text-[#F5A623] shrink-0`},void 0,!1,{fileName:A,lineNumber:238,columnNumber:37},void 0),(0,k.jsxDEV)(`a`,{href:`mailto:${t.contact_email||`kcekalam2026@gmail.com`}`,className:`hover:text-[#F5A623] transition-colors break-all`,children:t.contact_email||`kce.kalamcontact@gmail.com`},void 0,!1,{fileName:A,lineNumber:239,columnNumber:37},void 0)]},void 0,!0,{fileName:A,lineNumber:237,columnNumber:33},void 0)]},void 0,!0,{fileName:A,lineNumber:226,columnNumber:29},void 0)]},void 0,!0,{fileName:A,lineNumber:224,columnNumber:25},void 0),(0,k.jsxDEV)(`div`,{className:`col-span-1`,children:[(0,k.jsxDEV)(`style`,{children:`
                                .social-link-facebook:hover .social-badge-facebook {
                                    background: #1877F2 !important;
                                    border-color: #1877F2 !important;
                                    box-shadow: 0 0 16px rgba(24, 119, 242, 0.6) !important;
                                    transform: scale(1.12);
                                    color: #ffffff !important;
                                }
                                .social-link-facebook:hover .social-text-facebook {
                                    color: #1877F2 !important;
                                }

                                .social-link-youtube:hover .social-badge-youtube {
                                    background: #FF0000 !important;
                                    border-color: #FF0000 !important;
                                    box-shadow: 0 0 16px rgba(255, 0, 0, 0.6) !important;
                                    transform: scale(1.12);
                                    color: #ffffff !important;
                                }
                                .social-link-youtube:hover .social-text-youtube {
                                    color: #FF0000 !important;
                                }

                                .social-link-instagram:hover .social-badge-instagram {
                                    background: linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%) !important;
                                    border-color: #dc2743 !important;
                                    box-shadow: 0 0 16px rgba(220, 39, 67, 0.6) !important;
                                    transform: scale(1.12);
                                    color: #ffffff !important;
                                }
                                .social-link-instagram:hover .social-text-instagram {
                                    color: #E4405F !important;
                                }

                                .social-link-linkedin:hover .social-badge-linkedin {
                                    background: #0A66C2 !important;
                                    border-color: #0A66C2 !important;
                                    box-shadow: 0 0 16px rgba(10, 102, 194, 0.6) !important;
                                    transform: scale(1.12);
                                    color: #ffffff !important;
                                }
                                .social-link-linkedin:hover .social-text-linkedin {
                                    color: #0A66C2 !important;
                                }
                            `},void 0,!1,{fileName:A,lineNumber:246,columnNumber:29},void 0),(0,k.jsxDEV)(`h3`,{className:`text-sm sm:text-base font-semibold text-white mb-2 sm:mb-3`,children:`Follow Us`},void 0,!1,{fileName:A,lineNumber:292,columnNumber:29},void 0),(0,k.jsxDEV)(`div`,{className:`flex flex-col gap-2.5`,children:[{id:`facebook`,Icon:v,label:`Facebook`,href:t.facebook_url||`https://www.facebook.com/share/1ERFLsRYj7/`,brandColor:`#1877F2`,bg:`#1877F2`,glow:`0 0 16px rgba(24, 119, 242, 0.6)`},{id:`youtube`,Icon:S,label:`Youtube`,href:t.youtube_url||`https://www.youtube.com/@wekceians?si=2UClrWxuRShi8Xoy`,brandColor:`#FF0000`,bg:`#FF0000`,glow:`0 0 16px rgba(255, 0, 0, 0.6)`},{id:`instagram`,Icon:y,label:`Instagram`,href:t.instagram_url||`https://www.instagram.com/kcekalam/`,brandColor:`#E4405F`,gradient:`linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)`,glow:`0 0 16px rgba(220, 39, 67, 0.6)`},{id:`linkedin`,Icon:b,label:`LinkedIn`,href:t.linkedin_url||`https://www.linkedin.com/school/wekceians/`,brandColor:`#0A66C2`,bg:`#0A66C2`,glow:`0 0 16px rgba(10, 102, 194, 0.6)`}].map((e,t)=>{let n=f===t;return(0,k.jsxDEV)(`a`,{href:e.href,target:`_blank`,rel:`noopener noreferrer`,onMouseEnter:()=>p(t),onMouseLeave:()=>p(null),className:`social-link-${e.id} flex items-center gap-2.5 text-xs sm:text-sm transition-colors duration-200 cursor-pointer`,style:{color:n?e.brandColor:`rgba(216, 212, 240, 0.8)`},children:[(0,k.jsxDEV)(`div`,{className:`social-badge-${e.id} w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all duration-300`,style:{background:n?e.gradient||e.bg:`rgba(245, 166, 35, 0.1)`,border:n?`1px solid ${e.brandColor}`:`1px solid rgba(245, 166, 35, 0.2)`,color:n?`#ffffff`:`rgba(255, 255, 255, 0.9)`,boxShadow:n?e.glow:`none`,transform:n?`scale(1.12)`:`scale(1)`},children:(0,k.jsxDEV)(e.Icon,{size:14},void 0,!1,{fileName:A,lineNumber:360,columnNumber:49},void 0)},void 0,!1,{fileName:A,lineNumber:346,columnNumber:45},void 0),(0,k.jsxDEV)(`span`,{className:`social-text-${e.id} transition-colors duration-200 font-medium`,style:{color:n?e.brandColor:void 0},children:e.label},void 0,!1,{fileName:A,lineNumber:362,columnNumber:45},void 0)]},t,!0,{fileName:A,lineNumber:334,columnNumber:41},void 0)})},void 0,!1,{fileName:A,lineNumber:293,columnNumber:29},void 0)]},void 0,!0,{fileName:A,lineNumber:244,columnNumber:25},void 0),(0,k.jsxDEV)(`div`,{className:`col-span-2 lg:col-span-1`,children:[(0,k.jsxDEV)(`h3`,{className:`text-sm sm:text-base font-semibold text-white mb-2 sm:mb-3`,children:`Location`},void 0,!1,{fileName:A,lineNumber:377,columnNumber:29},void 0),(0,k.jsxDEV)(`div`,{className:`w-full h-32 sm:h-36 rounded-lg overflow-hidden border border-[#F5A623]/30 shadow-md`,children:(0,k.jsxDEV)(`iframe`,{src:`https://maps.google.com/maps?q=Karpagam%20College%20of%20Engineering&t=&z=13&ie=UTF8&iwloc=&output=embed`,className:`w-full h-full`,style:{border:0},allowFullScreen:``,loading:`lazy`,title:`Karpagam College of Engineering Location`},void 0,!1,{fileName:A,lineNumber:379,columnNumber:33},void 0)},void 0,!1,{fileName:A,lineNumber:378,columnNumber:29},void 0)]},void 0,!0,{fileName:A,lineNumber:376,columnNumber:25},void 0)]},void 0,!0,{fileName:A,lineNumber:202,columnNumber:21},void 0),(0,k.jsxDEV)(`div`,{className:`relative z-10 border-t border-[#D62C76]/15 pt-4 text-center text-xs text-gray-400`,children:(0,k.jsxDEV)(`p`,{children:[`© `,t.event_year||`2027`,` `,t.website_name||`Dhruva`,` Team. All rights reserved.`]},void 0,!0,{fileName:A,lineNumber:392,columnNumber:25},void 0)},void 0,!1,{fileName:A,lineNumber:391,columnNumber:21},void 0)]},void 0,!0,{fileName:A,lineNumber:175,columnNumber:17},void 0)]},void 0,!0,{fileName:A,lineNumber:56,columnNumber:13},void 0)]},void 0,!0,{fileName:A,lineNumber:46,columnNumber:9},void 0)};export{D as n,x as r,M as t};