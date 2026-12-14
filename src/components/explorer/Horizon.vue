<template>
  <div class="horizon" aria-hidden="true">
    <svg viewBox="0 0 960 300" preserveAspectRatio="none">
      <defs>
        <linearGradient id="v-graphite" x1="0" x2=".28" y1="0" y2="1">
          <stop stop-color="#08090e"/>
          <stop offset=".46" stop-color="#151720"/>
          <stop offset=".8" stop-color="#454956"/>
          <stop offset="1" stop-color="#b98866"/>
        </linearGradient>
        <linearGradient id="v-copper" x1=".54" x2=".63" y1="0" y2=".75">
          <stop stop-color="#fff3dd"/>
          <stop offset=".025" stop-color="#ffbb86"/>
          <stop offset=".12" stop-color="#b96334"/>
          <stop offset=".35" stop-color="#4c2b21"/>
          <stop offset=".72" stop-color="#19161a"/>
          <stop offset="1" stop-color="#0e1016"/>
        </linearGradient>
        <linearGradient id="v-rim">
          <stop stop-color="#ff9344" stop-opacity="0"/>
          <stop offset=".42" stop-color="#ffad72"/>
          <stop offset=".64" stop-color="#fff4e3"/>
          <stop offset="1" stop-color="#ff9745" stop-opacity=".1"/>
        </linearGradient>
        <linearGradient id="v-slate" x1=".45" x2=".52" y1="0" y2=".71">
          <stop stop-color="#777681"/>
          <stop offset=".14" stop-color="#34353f"/>
          <stop offset=".53" stop-color="#171921"/>
          <stop offset="1" stop-color="#0c0d12"/>
        </linearGradient>
      </defs>
      <path fill="url(#v-graphite)" d="M0 0H840C724 10 565 156 367 180S109 127 0 155Z"/>
      <path fill="url(#v-copper)" stroke="url(#v-rim)" stroke-width="1.5"
        d="M0 163C425 219 478 134 676 63S916 40 980 86V330H0Z"/>
      <path fill="url(#v-slate)" stroke="url(#v-rim)"
        d="M70 310C360 298 500 203 662 175S855 148 980 4V330H70Z"/>
    </svg>
  </div>
</template>
<style scoped>
.horizon {
  position:absolute; inset:0 0 0 auto; width:72%; pointer-events:none; z-index:-1;
  background:radial-gradient(ellipse at 68% 28%,#bd764c 0%,#543429 18%,#1e1a20 42%,#0e1016 72%);
  mask-image:linear-gradient(90deg,transparent,#000 47%);
}
svg { width:100%; height:100%; }
@media(max-width:760px) {
  .horizon { width:95%; opacity:.65; mask-image:linear-gradient(90deg,transparent 15%,#000 90%); }
}
</style>
