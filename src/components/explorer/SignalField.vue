<script setup lang="ts">
import { onMounted, ref } from 'vue';
const canvas = ref<HTMLCanvasElement>();
// A static illustration, rendered once. No animation loop on data-heavy pages.
onMounted(() => {
  const ctx = canvas.value?.getContext('2d');
  if (!ctx) return;
  ctx.scale(2, 2);
  let seed = 59;
  function noise() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function dot(x: number, y: number, r: number, color: string) {
    ctx!.fillStyle = color;
    ctx!.beginPath();
    ctx!.arc(x, y, r, 0, Math.PI * 2);
    ctx!.fill();
  }
  function halo(x: number, y: number, r: number, color: string) {
    const light = ctx!.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, color);
    light.addColorStop(1, '#ff600000');
    ctx!.fillStyle = light;
    ctx!.fillRect(x-r, y-r, 2*r, 2*r);
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i=0; i<680; i++) dot(noise()*960, noise()*350, noise()**3 * 1.15, 'rgba(255,154,65,' + noise()*.72 + ')');
  const point = (x: number, t: number) => {
    const peak = (center: number, spread: number) => Math.exp(-(((x-center)/spread)**2));
    return 222 + 110*t - (168 + 62*t)*peak(524+370*t, 124+76*t) -
      79*peak(110+180*t, 125) - 117*peak(1020-132*t, 160) + 32*Math.sin(x/90 + t*8);
  };
  halo(565,93,135,'#ff630021');
  halo(787,180,185,'#ff550020');
  for (let j=0; j<64; j++) {
    const t=j/63;
    ctx.beginPath();
    for (let x=0; x<=960; x+=2) ctx.lineTo(x, point(x,t));
    ctx.lineWidth=.85;
    ctx.strokeStyle = 'rgba(255,' + Math.floor(88+42*Math.cos(8*t)) + ',24,' + (.13+.48*Math.pow(Math.cos(5.5*t),6)) + ')';
    ctx.stroke();
    for (let x=0; x<960; x+=10) {
      const px=x+t*85;
      const y=point(px,t);
      dot(px,y,noise()*.78+.35,'rgba(255,151,72,'+(.16+noise()*.49)+')');
      if (j % 4 === 0 && x % 20 === 0 && j<60) {
        ctx.beginPath();
        ctx.moveTo(px,y);
        ctx.lineTo(px+85*4/63,point(px+85*4/63,t+4/63));
        ctx.strokeStyle='#ff791a33';
        ctx.stroke();
      }
    }
  }
  for (const [x,t,r] of [[225,.37,2],[365,.19,2.4],[466,.4,3.8],[543,.06,3.5],[630,.32,2.5],[712,.06,2],[810,.7,3.8],[886,.16,2]]) {
    const y=point(x,t);
    halo(x,y,r*9,'#ff6a0060');
    halo(x,y,r*4,'#ff6a00b0');
    dot(x,y,r,'#ffd3a0');
    ctx.beginPath();
    ctx.arc(x,y,r*2.7,0,Math.PI*2);
    ctx.strokeStyle='#ff9f3c6b';
    ctx.stroke();
  }
});
</script>
<template>
  <canvas ref="canvas" class="signal" width="1920" height="700" aria-hidden="true" />
</template>
<style scoped>
.signal { position:absolute; right:0; width:min(73%,1040px); height:100%; pointer-events:none; mask-image:linear-gradient(to right,transparent,#000 40%); }
@media(max-width:760px) {
  .signal { width:660px; right:-230px; opacity:.65; mask-image:linear-gradient(to right,transparent 30%,#000 80%); }
}
</style>
