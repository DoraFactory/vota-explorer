<template>
  <svg aria-hidden="true" viewBox="0 0 620 310" fill="none">
    <defs>
      <linearGradient id="glass" x1="0" x2=".95" y1="0" y2="1">
        <stop stop-color="#ffe4ab"/><stop offset=".18" stop-color="#e9741a"/>
        <stop offset=".44" stop-color="#732807"/><stop offset=".75" stop-color="#2c160e"/><stop offset="1" stop-color="#ff7c07"/>
      </linearGradient>
      <linearGradient id="rim" x2=".45" y2="1">
        <stop stop-color="#fff5c3"/><stop offset=".25" stop-color="#ff9f3d"/><stop offset=".5" stop-color="#e75911"/>
        <stop offset=".9" stop-color="#ff861b"/><stop offset="1" stop-color="#ffdda5"/>
      </linearGradient>
      <radialGradient id="halo">
        <stop stop-color="#ff800d" stop-opacity=".85"/><stop offset="1" stop-color="#ff6400" stop-opacity="0"/>
      </radialGradient>
      <path id="crest" d="M0 -99Q43 -73 86 -68C85 14 67 62 0 103C-67 62 -85 14 -86 -68Q-43 -73 0 -99Z"/>
      <filter id="light" x="-60%" y="-70%" width="220%" height="240%"><feGaussianBlur stdDeviation="7"/></filter>
    </defs>
    <ellipse cx="311" cy="254" rx="187" ry="28" fill="url(#halo)" opacity=".55"/>
    <g stroke="#ff943e" stroke-width=".7">
      <ellipse v-for="i in 6" :key="i" cx="312" cy="249" :rx="75+i*34" :ry="10+i*6" :opacity=".5-i*.065"/>
      <g transform="rotate(-17 310 150)">
        <ellipse cx="310" cy="150" rx="255" ry="88" opacity=".34"/>
        <ellipse cx="310" cy="150" rx="245" ry="81" opacity=".6" stroke-dasharray="1 9" stroke-width="2"/>
        <ellipse cx="310" cy="150" rx="188" ry="64" opacity=".36"/>
      </g>
    </g>
    <g v-for="(node, i) of [[129,143],[454,182],[108,254],[504,49],[209,85],[553,55],[382,259]]" :key="i"
      :transform="'translate(' + node.join(' ') + ')'">
      <circle r="14" fill="url(#halo)"/><circle r="2.7" fill="#ffdb92"/>
    </g>
    <g transform="translate(312,139) skewY(-6) scale(.93,1)">
      <use href="#crest" x="-4" stroke="#ff6400" stroke-width="10" filter="url(#light)"/>
      <use href="#crest" x="14" fill="url(#glass)" stroke="url(#rim)" stroke-width="2"/>
      <use href="#crest" x="8" stroke="#ffd087" opacity=".55"/>
      <use href="#crest" fill="url(#glass)" stroke="url(#rim)" stroke-width="3"/>
      <use href="#crest" transform="scale(.89)" fill="#23130e" stroke="#ffac59" stroke-width="1.5"/>
      <use href="#crest" transform="scale(.88)" fill="url(#glass)" fill-opacity=".72"/>
      <use href="#crest" transform="scale(.82)" stroke="#ffb562" stroke-opacity=".7" stroke-dasharray="1 4"/>
      <path d="M0-86Q38-64 75-59C74 11 56 56 0 90Z" fill="#220b04" opacity=".28"/>
      <path d="m-33-4 22 22 45-47" stroke="#ff6c00" stroke-width="26" filter="url(#light)" />
      <path d="m-33-4 22 22 45-47" stroke="url(#rim)" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="m-33-6 22 22 45-47" stroke="#ffebbc" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <ellipse cx="297" cy="246" rx="76" ry="8" fill="url(#halo)"/>
  </svg>
</template>
