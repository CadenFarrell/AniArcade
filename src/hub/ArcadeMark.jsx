// AniArcade's logo on the title screen: FALLiNG_AiR's winking girl (credits.js, LOGO),
// the same picture as the phone icon. The top bar and the browser tab wear a closer crop
// of it, logo-small-96.png, because at 32px the whole head is too small to read.
//
// Set at a slight angle, the one tilted thing among square panels, so it reads as
// a sticker rather than a button. The corner radius is the picture's own, repeated
// here so the shadow follows it, and both are inline because one class used once
// is bytes in the hub's startup styles, which sit at their budget.
export default function ArcadeMark({ className = '' }) {
  return (
    <img
      src="/icons/logo-192.png"
      alt=""
      width="80"
      height="80"
      style={{ transform: 'rotate(-3deg)', borderRadius: '23.4%' }}
      className={`h-20 w-20 shadow-pop ${className}`}
    />
  );
}
