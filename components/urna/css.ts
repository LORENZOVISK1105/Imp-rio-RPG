/** Animações da urna de cédula impressa (CSS puro, injetado uma vez). */
export const URNA_CSS = `
.pp-paper{background:#fdfcf8;background-image:repeating-linear-gradient(0deg,transparent 0 31px,rgba(0,0,0,.025) 31px 32px);box-shadow:0 1px 0 #fff inset,0 18px 40px rgba(0,0,0,.35)}
@keyframes pp-print{from{transform:translateY(-110%)}to{transform:translateY(0)}}
@keyframes pp-flip-next{0%{transform:rotateY(0) ;filter:brightness(1)}100%{transform:rotateY(-104deg);filter:brightness(.7)}}
@keyframes pp-flip-prev{0%{transform:rotateY(-104deg);filter:brightness(.7)}100%{transform:rotateY(0);filter:brightness(1)}}
@keyframes pp-under{from{opacity:.3;transform:scale(.985)}to{opacity:1;transform:scale(1)}}
@keyframes pp-sweep{0%{transform:translateY(-110%)}100%{transform:translateY(420%)}}
@keyframes pp-row{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}
@keyframes pp-tick{from{stroke-dashoffset:30}to{stroke-dashoffset:0}}
@keyframes pp-lift{0%{transform:perspective(900px) rotateX(18deg) translateY(30px) scale(.94);opacity:.4}100%{transform:perspective(900px) rotateX(0) translateY(0) scale(1);opacity:1}}
@keyframes pp-pop{0%{transform:scale(0) rotate(-30deg)}70%{transform:scale(1.2) rotate(6deg)}100%{transform:scale(1) rotate(0)}}
@keyframes pp-spin{to{transform:rotate(360deg)}}
@keyframes pp-blink{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes pp-scanline{0%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
@keyframes pp-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-7px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
@keyframes pp-thunk{0%{transform:translateY(0)}35%{transform:translateY(5px)}100%{transform:translateY(0)}}
@keyframes pp-confetti{0%{transform:translate3d(0,-10vh,0) rotate(0);opacity:1}100%{transform:translate3d(var(--dx),110vh,0) rotate(var(--rot));opacity:1}}
@keyframes pp-draw{to{stroke-dashoffset:0}}
@keyframes pp-letter{from{opacity:0;transform:translateY(24px) scale(.6)}to{opacity:1;transform:none}}
@keyframes pp-stamp{0%{transform:scale(3) rotate(-24deg);opacity:0}65%{transform:scale(.92) rotate(-9deg);opacity:1}100%{transform:scale(1) rotate(-9deg);opacity:1}}
@keyframes pp-ring{0%{transform:scale(.4);opacity:.9}100%{transform:scale(2.6);opacity:0}}
@keyframes pp-fade{from{opacity:0}to{opacity:1}}
.pp-pen{cursor:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28'><path d='M3 25 L5 18 L19 4 L24 9 L10 23 Z' fill='%231b2a7a' stroke='white' stroke-width='1.5'/></svg>") 3 25,crosshair}
.pp-hand{cursor:grab}
@media (prefers-reduced-motion:reduce){.pp-paper *,.pp-anim{animation-duration:.01ms!important;animation-delay:0ms!important;transition-duration:.01ms!important}}
`;
