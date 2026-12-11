import { useId } from "react";
import type { Plate } from "../lib/protocol";

export function Patente({ plate }: { plate: Plate }) {
  const id = useId();
  return (
    <svg className="plate" viewBox="0 0 480 166" role="img" aria-label={`Patente ${plate.letters} ${plate.digits}`}>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#fffcf1" />
          <stop offset=".68" stopColor="#f8f3df" />
          <stop offset="1" stopColor="#ddd8c8" />
        </linearGradient>
        <g id={`${id}-screw`}>
          <rect width="33" height="8" x="-16.5" y="-4" rx="4" fill="#18252b" />
          <circle r="7" fill="#b4b7aa" stroke="#5e6664" strokeWidth="2" />
          <path d="M-3.5 3l7-6" stroke="#39494a" strokeWidth="2" />
        </g>
      </defs>
      <rect x="3" y="5" width="474" height="158" rx="14" fill="#263033" stroke="#111f24" strokeWidth="4"/>
      <rect x="3" y="2" width="474" height="157" rx="14" fill={`url(#${id})`} stroke="#15252a" strokeWidth="4" />
      <rect x="14" y="34" width="452" height="99" rx="6" fill="#141c20" />
      <text x="240" y="26" textAnchor="middle" fill="#4195c1" fontSize="22" fontWeight="900" letterSpacing="1.4" textLength="181" lengthAdjust="spacingAndGlyphs">ARGENTINA</text>
      <g transform="translate(37 19)">
        <circle cy="-10" r="4" fill="#e9ad33"/>
        <ellipse rx="7" ry="10" fill="#fcf6e4" stroke="#47837d" strokeWidth="2" />
        <path d="M-6 0a6 9 0 0 1 12 0" fill="#73bee3"/>
        <path d="M0 6V-5" stroke="#724022" strokeWidth="1.5"/>
        <circle cy="-4" r="2.3" fill="#db482e"/>
        <path d="M-6 2H6" stroke="#c59c62" strokeWidth="3"/>
      </g>
      {[94,386].map(x => <g key={x}>
        <use href={`#${id}-screw`} x={x} y="19" />
        <use href={`#${id}-screw`} x={x} y="146" />
      </g>)}
      <g className="characters" fill="#fffcf2" textAnchor="middle" fontSize="130" fontWeight="600">
        {[...plate.letters, ...plate.digits].map((char,i) =>
          <text key={i} x={55 + i * 66 + (i >= 3 ? 40 : 0)} y="125">{char}</text>
        )}
      </g>
    </svg>
  );
}
